# Tiến độ dự án

Chủ dự án đã phê duyệt kế hoạch và yêu cầu triển khai P01. Dùng [lộ trình](docs/IMPLEMENTATION_PLAN.md) cho phụ thuộc và tiêu chí nghiệm thu, [kế hoạch kiểm thử](docs/TESTING_PLAN.md) cho bằng chứng và [bảng quyết định](docs/PROJECT_ANALYSIS.md) cho giả định cần chốt.

## Thiết kế

- [x] Đọc đặc tả nguồn, bảng và hình minh họa; ghi nhận mâu thuẫn và quyết định mở.
- [x] Soạn bộ tài liệu và sơ đồ thiết kế.
- [x] Chủ dự án duyệt kế hoạch, stack và khởi tạo trên Testnet. Các quyết định nghiệp vụ D01–D11 vẫn theo cổng nghiệm thu của từng pha.

## Triển khai

- [x] P01 Khởi tạo workspace, môi trường và cấu hình CI. Xem bằng chứng nghiệm thu bên dưới.
- [ ] P02 Database, API và worker nền tảng.
- [ ] P03 Danh tính, phiên, người dùng và KYC.
- [ ] P04 Ví, trustline và giao dịch Stellar Testnet.
- [ ] P05 Reputation Registry và Soroban Escrow.
- [ ] P06 Xác minh chứng từ, Credit Scoring và Oracle.
- [ ] P07 Luồng cho vay, giải ngân, trả nợ, hoàn vốn và đối soát.
- [ ] P08 Frontend và kiểm thử tích hợp.
- [ ] P09 Bảo mật, phục hồi và đo hiệu năng.
- [ ] P10 Triển khai demo Testnet, bàn giao tài liệu và đánh giá Anchor/Sandbox.

Mỗi mục hoàn tất ghi bằng chứng vào PR hoặc báo cáo kiểm thử liên quan và cập nhật các giả định đã được duyệt trong tài liệu. Duy trì trạng thái chưa hoàn tất cho cổng phê duyệt, ca kiểm thử bị chặn và hạng mục phụ thuộc đối tác.

## Bằng chứng P01

- [x] pnpm cài dependencies và tái kiểm tra lockfile. Lint, Prisma validate/generate và build web/API thành công.
- [x] Web và API khởi động, smoke test kết nối PostgreSQL 17.12 và Stellar Testnet RPC. API từ chối cấu hình `PUBLIC` và trả HTTP 503 khi dừng PostgreSQL.
- [x] Rustfmt, Clippy và hai unit test contract đạt. Stellar CLI build và đọc được giao diện của hai tệp Wasm cục bộ.
- [x] Gitleaks quét tệp dự án, actionlint kiểm workflow, Docker Compose kiểm tra manifest.
- [ ] Chạy workflow trên GitHub Actions và khởi động PostgreSQL qua Docker Compose khi có runner và Docker Engine. Kết nối DB đã được xác minh trực tiếp với PostgreSQL tạm.
