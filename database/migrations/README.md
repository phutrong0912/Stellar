# Migration dữ liệu

- P01 khởi tạo cấu hình Prisma với SQLite cục bộ (`apps/api/prisma/schema.prisma`) để nhóm phát triển chạy trực tiếp trên Windows/Linux/macOS mà không cần Docker hay PostgreSQL.
- Khi cần xem dữ liệu trực quan, chạy `npm run db:studio`.
- Các migration nghiệp vụ chi tiết bắt đầu từ P02 (`npm run db:push` / `prisma migrate`).
- `001_sample_intake.sql` bổ sung ba bảng hồ sơ mẫu và giữ nguyên dữ liệu cũ. Setup cục bộ dùng `npm run db:push`; kiểm thử tích hợp tạo SQLite tạm từ SQL này.
- `002_sample_loan_requests.sql` bổ sung bản nháp, trạng thái đăng và giữ chỗ mẫu. Chạy `npm run setup` để đồng bộ SQLite trên nhánh hiện tại.
- `004_accounts.sql` bổ sung tài khoản, phiên đăng nhập và liên kết hồ sơ với tài khoản. Hồ sơ cũ có liên kết trống. Giao diện hiện tại sử dụng hồ sơ được tạo từ tài khoản.
- `005_wallet_and_demo_profiles.sql` bổ sung địa chỉ ví, yêu cầu ký xác minh và phiên bản bộ hồ sơ mẫu. Các hồ sơ hiện có được giữ lại.
- `006_testnet_escrow.sql` lưu chế độ thanh toán của yêu cầu, thông tin cố định của Escrow Testnet, giao dịch chờ đối soát và biên nhận đã xác nhận. Các yêu cầu hiện có tiếp tục ở chế độ mô phỏng.
- `007_testnet_installments.sql` lưu gốc, lãi, thời điểm trả và mã giao dịch đã xác nhận của từng kỳ. Khoản vay trên hợp đồng Testnet cũ giữ lịch sử trước đó. Lịch trả mới được cam kết trên hợp đồng phiên bản 2 khi cấp vốn.
- `003_sample_loan_funding.sql` bổ sung số dư và lịch sử khóa/hoàn vốn mô phỏng. Dữ liệu khoản vay hiện có được giữ nguyên.
