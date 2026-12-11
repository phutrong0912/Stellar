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

Tiền tố `/v1/sample-onboarding`. Các route sử dụng hồ sơ và chứng từ mô phỏng. Người vay chỉ quản lý hồ sơ gắn với tài khoản của mình. Hàng chờ và quyết định duyệt yêu cầu vai `REVIEWER`.

## Tài khoản và phiên đăng nhập

| Phương thức và đường dẫn | Quyền và kết quả |
| --- | --- |
| `POST /v1/auth/register` | Nhận `username`, `password`, `role` là `BORROWER` hoặc `LENDER`. Trả thông tin tài khoản và mở phiên. |
| `POST /v1/auth/login` | Nhận `username`, `password`. Áp dụng cho cả ba vai. |
| `GET /v1/auth/me` | Trả tài khoản của phiên hiện tại. |
| `POST /v1/auth/logout` | Thu hồi phiên hiện tại và xóa cookie. |

Người duyệt được cấp bằng lệnh nội bộ. Mật khẩu băm scrypt với salt riêng. Cookie phiên có HttpOnly và SameSite Strict, hết hạn sau 12 giờ. API kiểm tra phiên và vai từ SQLite ở mỗi thao tác, kiểm tra Origin trên yêu cầu ghi từ trình duyệt và giới hạn lượt thử đăng nhập và đăng ký.

### Xác minh ví và đánh giá hồ sơ mẫu

- `POST /v1/wallet/challenge` nhận địa chỉ Stellar của vai người vay hoặc người cho vay. Phản hồi chứa thông điệp Testnet và nonce trong 5 phút.
- `POST /v1/wallet/verify` nhận nonce và chữ ký SEP-53 dạng base64. API đối chiếu chữ ký với địa chỉ và tài khoản, dùng nonce một lần và lưu địa chỉ công khai duy nhất mỗi tài khoản.
- Hồ sơ mới yêu cầu người vay đã liên kết ví và đồng ý xử lý dữ liệu mẫu. Danh mục trả ba nhóm và bộ chứng từ tương ứng. Chỉ ghi nhận xác minh sau khi có bộ chứng từ của nhóm. Kết quả hồ sơ chứa tổng điểm, hạng, các tiêu chí và dữ liệu tài chính mẫu dùng trong đánh giá.
- `POST /v1/sample-onboarding/loan-requests/quote` nhận số tiền và kỳ hạn. Tính hạn mức, khoản trả tối đa và lịch trả dự kiến từ hồ sơ của tài khoản. Tạo và đăng yêu cầu kiểm tra lại quyền, ví, hồ sơ, hạn mức và điều khoản. Danh sách cho vay hiển thị điểm và hạng mẫu cùng điều khoản khoản vay.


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

Người vay tạo, đăng, hủy và xem yêu cầu của mình. Người cho vay xem khoản đã đăng, giữ chỗ, khóa vốn và nhận hoàn về đúng số dư tài khoản. API trả 403 khi tài khoản đăng nhập sai vai.

Tiền tố `/v1/sample-onboarding/loan-requests`. Yêu cầu Bearer token của hồ sơ mẫu đã xác minh.

| Endpoint | Tác động |
| --- | --- |
| `GET /` | Liệt kê bản nháp và yêu cầu của phiên cùng danh sách đã đăng. Cập nhật trạng thái hết hạn theo đồng hồ API. |
| `POST /` | Lưu bản nháp theo `clientRequestId`, mục đích, số tiền và kỳ hạn. API tính điều khoản từ dữ liệu Fintech mẫu. Dùng lại cùng mã cho cùng dữ liệu trả về bản nháp cũ. |
| `POST /:id/publish` | Chủ bản nháp gửi `expectedVersion` và `confirmTerms: true`. Mở chờ cấp vốn 72 giờ. Mỗi tài khoản người vay chỉ có một yêu cầu đang mở hoặc giữ chỗ. |
| `POST /:id/reserve` | Người khác định danh gửi `expectedVersion`. Chỉ giữ được yêu cầu đang mở, trong tối đa 30 phút và trong hạn cấp vốn. Phiên lặp lại cùng yêu cầu không kéo dài thời hạn. |
| `POST /:id/cancel` | Chủ yêu cầu gửi `expectedVersion`. Hủy bản nháp hoặc yêu cầu còn hạn và xóa giữ chỗ nếu có. |

Hết hạn giữ chỗ khi vẫn trong hạn cấp vốn sẽ mở lại yêu cầu. Hết hạn cấp vốn sẽ chuyển sang `EXPIRED`. Hạn được tính theo thời điểm xử lý của API. Các thao tác ở đây áp dụng cho dữ liệu mô phỏng, chưa tạo giao dịch hoặc khóa tài sản.

### Khóa và hoàn vốn mẫu

- `POST /:id/fund` nhận phiên bản yêu cầu, số tiền phải bằng toàn bộ gốc và xác nhận điều khoản của người giữ chỗ. API giảm số dư mẫu và ghi thời hạn xác nhận 24 giờ trong cùng giao dịch.
- Khi đến hạn hoặc người vay hủy sau khi vốn được khóa, yêu cầu chuyển sang `REFUND_PENDING`. Hạn cấp vốn 72 giờ không đóng khoản đã khóa. Hồ sơ tiếp tục giữ giới hạn một khoản mở cho tới khi hoàn thành hoàn vốn.
- `POST /:id/refund` nhận phiên bản yêu cầu và xác thực phiên đã khóa vốn. API hoàn toàn bộ gốc về số dư của định danh đã khóa, ghi thời điểm hoàn và chuyển sang `REFUNDED` trong cùng giao dịch. Xử lý lặp trả về kết quả đã ghi.

## Giao dịch Escrow Testnet

- Yêu cầu mới mang chế độ `MOCK` hoặc `TESTNET` cố định từ khi tạo. Người cho vay liên kết ví Testnet trước khi giữ chỗ trong chế độ Testnet.
- `POST /v1/sample-onboarding/loan-requests/:id/chain/prepare` nhận `action` (`FUND`, `DISBURSE`, `CANCEL`, `REFUND`) và `expectedVersion`. Cấp vốn và nhận vốn yêu cầu `confirmTerms: true`. API trả XDR dành cho đúng ví, mã giao dịch dự kiến và hạn ký.
- `POST /v1/sample-onboarding/loan-requests/:id/chain/submit` nhận `action` và XDR đã ký. API chỉ gửi khi mã giao dịch khớp giao dịch đã chuẩn bị và ví thuộc đúng bên giao dịch.
- Tải lại danh sách để đối soát sổ cái. Số tiền và hai ví trên hợp đồng phải khớp điều khoản đã lưu. Sau khi xác nhận, API trả trạng thái, thời điểm và liên kết nhận diện giao dịch nếu giao dịch được gửi qua ứng dụng. Trạng thái gửi XDR chưa xác nhận việc chuyển tiền.
- Với `REPAY`, `/chain/prepare` yêu cầu `installment` là số thứ tự kỳ tiếp theo và `confirmTerms: true`. API và hợp đồng đối chiếu lịch gốc/lãi đã ghim khi cấp vốn. Tài khoản người vay ký đúng một kỳ và gửi qua `/chain/submit`. Danh sách khoản vay trả gốc, lãi, ngày đến hạn, thời điểm trả và mã giao dịch theo kỳ. Sau khi sổ cái xác nhận kỳ cuối, API hiển thị `SETTLED` và giải phóng giới hạn một khoản đang mở.
- `GET /` trả thêm số dư mô phỏng và các khoản do phiên hiện tại khóa vốn. Bản ghi khóa/hoàn trong SQLite chỉ phục vụ mô phỏng.

### Xem giao dịch Testnet trước khi ký

- `GET /v1/config/stellar` cung cấp `assetIssuer` khi bật chế độ thanh toán Testnet. Giao diện đọc số dư XLM và trustline theo đúng nhà phát hành từ Horizon Testnet. Kiểm tra này hỗ trợ thao tác. API và hợp đồng tiếp tục xác thực quyền và giao dịch.
- Phản hồi chuẩn bị XDR gồm `feeStroops` (chuỗi số nguyên), `destination` và `expiresAt`. Giao diện hiển thị phí tối đa, địa chỉ nhận, thời hạn ký và số tiền tương ứng. Bước gửi vẫn yêu cầu XDR đã ký qua Freighter và xác nhận dòng tiền sau đối soát.
