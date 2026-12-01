# Thiết kế bảo mật và quyền riêng tư

## Danh tính và quyền

- **Non-custodial 100%:** Người dùng tự giữ khóa bí mật trong ví **Freighter**. Backend và Frontend tuyệt đối không yêu cầu nhập seed phrase/secret key và không lưu khóa ví người dùng ở database hay log.
- **Đăng nhập ví (Challenge-Response):** Server tạo nonce ngẫu nhiên có thời hạn ngắn gắn với `address`, `network = TESTNET` và `origin`; chỉ tạo cookie phiên (`HttpOnly`, `SameSite=Lax`) sau khi xác minh chữ ký và tiêu hủy nonce trong một transaction.
- **Phân quyền rõ ràng:** Tách quyền `BORROWER`, `LENDER`, `REVIEWER`, `OPERATOR` ở API; cấm `REVIEWER` tự duyệt hồ sơ KYC hoặc chứng từ của chính mình; cấm `LENDER` tự cấp vốn cho khoản vay của chính mình (`lender != borrower`).
- **Tách bí mật khỏi mã nguồn:** Các khóa thử nghiệm của hệ thống như `ORACLE_SIGNER_SECRET`, `SESSION_SECRET`, `DOCUMENT_ENCRYPTION_KEY` chỉ lưu trong tệp `.env` cục bộ (đã nằm trong `.gitignore`) khi chạy dev, hoặc KMS/Secret Manager khi triển khai lên server. Không commit bất kỳ khóa bí mật nào lên Git.
- **Chặn nhầm mạng:** API kiểm tra biến môi trường `STELLAR_NETWORK` lúc khởi động và từ chối chạy nếu cấu hình là `PUBLIC` trong môi trường demo/phát triển.

## Dữ liệu Off-chain và On-chain

| Loại dữ liệu | Nơi lưu và biện pháp bảo vệ |
| --- | --- |
| Hồ sơ KYC thử nghiệm, chứng từ điện/nước/học phí, mục đích vay chi tiết | **Off-chain:** Lưu tại SQLite/PostgreSQL và thư mục chứng từ cách ly (`storage/documents/`, nằm trong `.gitignore`), mã hóa AES-256-GCM trước khi ghi đĩa. Không lưu trong thư mục public của web. |
| Kết quả chấm điểm chi tiết và lý do | **Off-chain:** Chỉ chủ hồ sơ và reviewer được xem đầy đủ; nếu thiếu dữ liệu hoặc chưa có policy đã duyệt thì chặn cấp hạn mức (`score = null`). |
| Cam kết (`commitment` hash), mức tín nhiệm, điều khoản khoản vay và lịch sử thanh toán | **On-chain (Stellar Testnet):** Chỉ lưu dữ liệu ẩn danh hóa theo danh mục cho phép; dùng salt bí mật khi tạo hash để chống dò ngược danh tính. |
| Log vận hành và `audit_events` | **Off-chain:** Ghi mã tương quan (`requestId`), hành động, thời gian và kết quả; không ghi token phiên, XDR nhạy cảm hay nội dung file chứng từ vào log. |

## Căn cứ pháp lý khi định hướng mở rộng thực tế

- Mọi chạy thử hiện tại chỉ dùng **Stellar Testnet**, tài sản thử và **dữ liệu phi cá nhân** (mô phỏng).
- Nếu phát triển sang Sandbox thực tế tại Việt Nam, cần đội pháp lý rà soát [Nghị định 94/2025/NĐ-CP](https://chinhphu.vn/?docid=213519&pageid=27160) (cơ chế thử nghiệm có kiểm soát P2P Lending & chấm điểm tín dụng) và [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160&typegroupid=3) trước khi xử lý tiền thật hoặc dữ liệu người dùng thật.
