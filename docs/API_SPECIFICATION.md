# Đặc tả REST API

Tiền tố `/v1`. HTTPS và JSON UTF-8. UUID cho tài nguyên nội bộ, mã hex 32 byte cho ID khoản và hash; địa chỉ Stellar dùng StrKey. Tiền là chuỗi số nguyên dương theo đơn vị nhỏ nhất, timestamp ISO 8601 UTC. API lấy địa chỉ và deployment từ phiên/cấu hình. Danh sách dùng cursor mờ, sort ổn định và giới hạn số bản ghi. DTO whitelist và từ chối trường thừa.

| Method và path | Quyền | Đầu vào và kết quả chính |
| --- | --- | --- |
| `POST /auth/challenges` | Công khai, giới hạn tốc độ | `address`; trả `challengeId, challengeXdr, expiresAt, network`. |
| `POST /auth/sessions` | Có bằng chứng chữ ký | `challengeId, signedXdr`; consume nonce và đặt cookie phiên. Phiên đầu tạo tài khoản, trạng thái vai trò theo chính sách. |
| `DELETE /auth/session`, `GET /me` | Có phiên | Thu hồi phiên hoặc trả vai trò, ví và trạng thái hồ sơ. |
| `POST /me/consents`, `DELETE /me/consents/{id}` | Chủ hồ sơ | Cấp theo `purpose, source, noticeVersion` hoặc thu hồi, có audit lịch sử. |
| `POST /me/kyc`, `GET /me/kyc` | Borrower | Gửi hồ sơ đã có tài liệu scan thành công qua `documentIds` và thông tin cần thiết, đọc trạng thái/lý do. |
| `POST /me/documents`, `POST /me/documents/{id}/complete` | Chủ hồ sơ | Tạo upload một lần theo loại, kích thước; finalize vào hàng scan. |
| `POST /me/evidence`, `GET /me/evidence` | Borrower | Liên kết `documentId, consentId, sourceType`; đọc trạng thái, không tự xác nhận. |
| `GET /me/reputation` | Borrower | Kết quả, lý do, policy version, hạn mức nếu hợp lệ, trạng thái chứng thực và version ledger. |
| `GET /review/cases`, `POST /review/cases/{id}/decisions` | Reviewer được giao | Queue có lọc loại. Quyết định `outcome, reasonCode, expectedVersion`, ghi actor/audit và đưa job vào outbox khi thích hợp. |
| `POST /loan-drafts`, `PATCH /loan-drafts/{id}` | Borrower | `principal, term, rateBps, repaymentProposal, purpose`; kiểm policy, trả revision và báo lỗi nếu chưa đủ điều kiện. Revision đã ký bất biến. |
| `GET /loans`, `GET /loans/{id}` | Có phiên | Marketplace chỉ dữ liệu được công bố. Bên tham gia có thêm lịch, số dư và giao dịch của khoản. Trả `asOfLedger, indexedAt`. |
| `POST /transactions/prepare` | Theo action và vai trò | `action, resourceId, expectedVersion` và `amount` nếu trả. Trả `intentId, attemptId, unsignedXdr, expiresAt, operationId, summary, network`. |
| `POST /transactions/{intentId}/submit` | Chủ intent | `attemptId, signedXdr`; trả 202 với hash và trạng thái xử lý. |
| `GET /transactions/{intentId}` | Chủ intent | Trả lifecycle intent và attempt, mã lỗi, kết quả ledger nếu có. |
| `GET /config/stellar` | Công khai | Công bố deployment, mạng, contract ID, asset code/issuer và decimals. |

## Giao dịch và quyền

- Actions người dùng gồm `SET_TRUST` theo ví đang liên kết, `OPEN`, `CANCEL`, `ACCEPT`, `REPAY` theo borrower của tài nguyên, `FUND` theo lender khác borrower. Refund/đánh dấu hạn do worker gọi theo điều kiện công khai. Oracle xuất bản bằng principal nội bộ và hàng chờ, qua signer riêng.
- `Idempotency-Key` bắt buộc khi tạo tài nguyên, quyết định, prepare hoặc submit. Lặp cùng principal/scope/key và canonical payload trả kết quả cũ. Cùng khóa khác payload trả 409. Rebuild hết hạn dùng intent cũ và attempt mới theo [kiến trúc](ARCHITECTURE.md).
- `summary` chứa action, loan ID, asset, số tiền, địa chỉ liên quan, phí dự kiến, terms hash, network và hạn. Server chỉ chấp nhận envelope tương ứng intent, bảo toàn body đã mô phỏng, kiểm signer/source, auth entries, operation, contract, argument và time bounds. Auth challenge có template ký riêng, không đi vào pipeline gửi lên chuỗi.
- Attempt đi `PREPARED → SUBMITTED → CONFIRMED/FAILED/EXPIRED`. `UNKNOWN` là trạng thái tạm khi RPC mất kết nối. Chỉ `CONFIRMED` khi có kết quả thành công từ ledger; projection có thể theo sau, UI hiển thị chờ đồng bộ. Lỗi trustline, stale sequence hoặc fee thay đổi có thể yêu cầu prepare và ký lại.

## Lỗi và phiên bản

Lỗi có `code, message, requestId` và `fieldErrors` khi phù hợp. HTTP 400 cho schema/format, 401 cho phiên/chữ ký thiếu hoặc sai, 403 cho vai trò, 404 cho tài nguyên ẩn với bên ngoài, 409 cho revision/state/idempotency conflict, 422 cho `INSUFFICIENT_EVIDENCE`, `TRUSTLINE_REQUIRED` hoặc không đạt điều kiện, 429 cho giới hạn tốc độ, 503 cho RPC/signer suy giảm. Phát hành OpenAPI ở P02, thêm schema và contract tests theo từng pha. Chính sách phiên và challenge nằm tại [thiết kế bảo mật](SECURITY_DESIGN.md).
