# Đặc tả REST API

Tiền tố `/v1`. Giao tiếp JSON UTF-8. UUID cho tài nguyên nội bộ, mã hex 32 byte cho ID khoản và hash; địa chỉ Stellar dùng StrKey (`G...`). **Tiền luôn là chuỗi số nguyên dương theo đơn vị nhỏ nhất** (ví dụ `"10000000"` = `1.0000000` tài sản 7 chữ số thập phân), timestamp theo ISO 8601 UTC. Schema đầu vào được kiểm tra chặt bằng `Zod`, từ chối trường thừa.

## Endpoints

| Method và path | Quyền | Đầu vào và kết quả chính |
| --- | --- | --- |
| `GET /health` | Công khai | Trạng thái sống của API, mạng cấu hình (`TESTNET`) và thời gian UTC. |
| `GET /health/ready` | Công khai | Kiểm tra kết nối database SQLite/Prisma và xác thực passphrase của Stellar Testnet RPC. Trả HTTP 503 nếu chưa sẵn sàng. |
| `GET /config/stellar` | Công khai | Trả cấu hình mạng `TESTNET`, `horizonUrl`, `rpcUrl`, `reputationContractId`, `escrowContractId`, `assetCode`, `assetSacId`, `decimals`. |
| `POST /auth/challenges` | Công khai | `{ "address": "G..." }` -> trả `challengeId, challengeXdr, expiresAt, network`. |
| `POST /auth/sessions` | Có chữ ký ví | `{ "challengeId": "...", "signedXdr": "..." }` -> consume nonce, đặt cookie phiên `HttpOnly`. |
| `DELETE /auth/session`, `GET /me` | Có phiên | Đăng xuất hoặc lấy vai trò, ví đang liên kết và trạng thái KYC/tín nhiệm. |
| `POST /me/consents`, `DELETE /me/consents/:id` | Chủ hồ sơ | Cấp hoặc thu hồi đồng ý xử lý dữ liệu theo `purpose, sourceType, noticeVersion`. |
| `POST /me/documents` | Chủ hồ sơ | Tải chứng từ/ảnh thử nghiệm phi cá nhân vào thư mục cách ly có mã hóa, giới hạn kích thước và loại file. |
| `POST /me/kyc`, `GET /me/kyc` | Borrower | Gửi thông tin định danh thử nghiệm kèm `documentIds`; đọc trạng thái duyệt và mã lý do. |
| `POST /me/evidence`, `GET /me/evidence` | Borrower | Gửi bằng chứng thanh toán (`documentId, consentId, sourceType, obligationRef, dueAt, paidAt, amount`); chỉ đọc trạng thái, không tự duyệt. |
| `GET /me/reputation` | Borrower | Trả điểm tín nhiệm, band, hạn mức tối đa (hoặc `null` nếu thiếu bằng chứng/policy), `reasonCodes`, `policyVersion` và trạng thái SBT trên chuỗi. |
| `GET /review/cases`, `POST /review/cases/:id/decisions` | Reviewer | Xem hàng chờ KYC/chứng từ; duyệt/từ chối kèm `reasonCode` và `expectedVersion`. Cấm tự duyệt hồ sơ của mình. |
| `POST /loan-drafts`, `PATCH /loan-drafts/:id` | Borrower | Tạo/sửa bản nháp (`principal, termDays, rateBps, installments, purpose`); tính trước lịch trả theo công thức chuẩn trong `packages/shared`. |
| `GET /loans`, `GET /loans/:id` | Có phiên | Danh sách khoản vay công khai (ẩn PII). Hai bên của khoản vay xem được lịch trả, số dư và đối soát ledger (`asOfLedger`). |
| `POST /transactions/prepare` | Theo vai trò | Chuẩn bị `unsignedXdr` cho `SET_TRUST`, `OPEN`, `CANCEL`, `FUND`, `ACCEPT`, `REPAY` kèm `summary` tiếng Việt rõ ràng. |
| `POST /transactions/:intentId/submit` | Chủ intent | Nhận `signedXdr`, kiểm tra giữ nguyên thân giao dịch và đúng mạng `TESTNET`, nộp lên RPC và trả `txHash`. |
| `GET /transactions/:intentId` | Chủ intent | Theo dõi trạng thái `PREPARED -> SUBMITTED -> CONFIRMED/FAILED/EXPIRED`. |

## Quy tắc giao dịch và chống lỗi

- Mọi request tạo tài nguyên hoặc gửi giao dịch hỗ trợ `Idempotency-Key` để tránh tạo trùng khi mạng chập chờn hoặc bấm gửi 2 lần.
- Không chấp nhận bất kỳ cấu hình mạng nào khác ngoài `TESTNET` (trả lỗi cấu hình nếu phát hiện `PUBLIC`).
- Khi lỗi xác thực, trả JSON thống nhất `{ code, message, requestId, fieldErrors }` với HTTP code rõ ràng (`400`, `401`, `403`, `404`, `409`, `422`, `503`).

## API hồ sơ mẫu cục bộ

Tiền tố `/v1/sample-onboarding`. Các route này dùng danh mục giả lập và riêng với API KYC/chấm điểm thiết kế ở trên. Người nộp gửi mã ngẫu nhiên 32 byte dạng hex làm Bearer token, người duyệt dùng `SAMPLE_REVIEWER_TOKEN` do setup tạo.

| Endpoint | Quyền và tác động |
| --- | --- |
| `GET /catalog` | Công khai danh mục người nộp và chứng từ mẫu. |
| `POST /case`, `GET /case` | Tạo theo `applicantId` và đọc hồ sơ của chính phiên. Tạo lại cùng mẫu và cùng phiên trả về hồ sơ đã có. |
| `POST /case/documents` | Chủ hồ sơ thêm `templateId` vào bản nháp hoặc hồ sơ cần bổ sung. Gửi `expectedVersion`. Khi bổ sung, nộp lại một mẫu sẽ giữ bản trước ở trạng thái `SUPERSEDED`. |
| `POST /case/submit` | Chủ hồ sơ gửi bản có chứng từ đi duyệt. Sau yêu cầu bổ sung, phải có chứng từ mới trước khi gửi lại. Gửi `expectedVersion`. |
| `GET /review/cases`, `GET /review/cases/:id` | Người duyệt đọc hồ sơ đã từng gửi. |
| `POST /review/cases/:id/decisions` | Người duyệt ghi `REQUEST_INFO`, `VERIFY` hoặc `REJECT` cho hồ sơ đang chờ duyệt. Gửi `expectedVersion`, thêm `note` bắt buộc nếu yêu cầu bổ sung hoặc từ chối. |

Cập nhật phiên bản, chứng từ và lịch sử trong cùng giao dịch. Yêu cầu với phiên bản cũ hoặc sai trạng thái trả HTTP 409.

## API đăng và giữ chỗ mẫu

Tiền tố `/v1/sample-onboarding/loan-requests`. Yêu cầu Bearer token của hồ sơ mẫu đã xác minh.

| Endpoint | Tác động |
| --- | --- |
| `GET /` | Liệt kê bản nháp và yêu cầu của phiên cùng danh sách đã đăng. Cập nhật trạng thái hết hạn theo đồng hồ API. |
| `POST /` | Lưu bản nháp theo `clientRequestId`, mục đích, số tiền và kỳ hạn. API tính điều khoản từ dữ liệu Fintech mẫu. Dùng lại cùng mã cho cùng dữ liệu trả về bản nháp cũ. |
| `POST /:id/publish` | Chủ bản nháp gửi `expectedVersion` và `confirmTerms: true`. Mở chờ cấp vốn 72 giờ. Mỗi định danh chỉ được có một yêu cầu đang mở hoặc giữ chỗ. |
| `POST /:id/reserve` | Người khác định danh gửi `expectedVersion`. Chỉ giữ được yêu cầu đang mở, trong tối đa 30 phút và trong hạn cấp vốn. Phiên lặp lại cùng yêu cầu không kéo dài thời hạn. |
| `POST /:id/cancel` | Chủ yêu cầu gửi `expectedVersion`. Hủy bản nháp hoặc yêu cầu còn hạn và xóa giữ chỗ nếu có. |

Hết hạn giữ chỗ khi vẫn trong hạn cấp vốn sẽ mở lại yêu cầu. Hết hạn cấp vốn sẽ chuyển sang `EXPIRED`. Hạn được tính theo thời điểm xử lý của API. Các thao tác ở đây áp dụng cho dữ liệu mô phỏng, chưa tạo giao dịch hoặc khóa tài sản.

### Khóa và hoàn vốn mẫu

- `POST /:id/fund` nhận phiên bản yêu cầu, số tiền phải bằng toàn bộ gốc và xác nhận điều khoản của người giữ chỗ. API giảm số dư mẫu và ghi thời hạn xác nhận 24 giờ trong cùng giao dịch.
- Khi đến hạn hoặc người vay hủy sau khi vốn được khóa, yêu cầu chuyển sang `REFUND_PENDING`. Hạn cấp vốn 72 giờ không đóng khoản đã khóa. Hồ sơ tiếp tục giữ giới hạn một khoản mở cho tới khi hoàn thành hoàn vốn.
- `POST /:id/refund` nhận phiên bản yêu cầu và xác thực phiên đã khóa vốn. API hoàn toàn bộ gốc về số dư của định danh đã khóa, ghi thời điểm hoàn và chuyển sang `REFUNDED` trong cùng giao dịch. Xử lý lặp trả về kết quả đã ghi.
- `GET /` trả thêm số dư mô phỏng và các khoản do phiên hiện tại khóa vốn. Bản ghi khóa/hoàn trong SQLite chỉ phục vụ mô phỏng.
