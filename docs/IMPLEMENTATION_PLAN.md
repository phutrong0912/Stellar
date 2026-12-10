# Lộ trình triển khai

Lộ trình được tinh gọn thành **6 pha thực tế** cho đội ngũ Fintech và thành viên IT mới trên Windows (không dùng Docker). Mốc dùng ID P01–P06 trong [TASKS.md](../TASKS.md). D01–D12 tham chiếu [bảng quyết định](PROJECT_ANALYSIS.md).

| Pha | Nhiệm vụ chính | Phụ thuộc | Tiêu chí nghiệm thu | Kiểm thử |
| --- | --- | --- | --- | --- |
| **P01 Khởi tạo** | Khởi tạo `npm` workspaces (`apps/web`, `apps/api`, `packages/shared`), SQLite + Prisma, Soroban contract scaffold (`reputation`, `escrow`), script `setup`/`smoke` chạy trên Windows và GitHub Actions CI. | Đã duyệt D12 | Máy mới chỉ cần Node.js chạy `npm run setup` và `npm run dev` là lên được Web + API + kiểm tra Testnet RPC. API chặn mạng `PUBLIC`. | Build sạch TypeScript, unit test `packages/shared`, `cargo test`, `stellar contract build`, `npm run smoke`. |
| **P02 DB, API & Lõi Fintech** | Tạo schema 12 bảng trong Prisma, hoàn thiện module công thức vay (lãi đơn, lịch trả, làm tròn) & khung quy tắc Credit Scoring trong `packages/shared` để nhóm Fintech đối chiếu. | P01 | Migrate DB trống (`dev.db`) thành công, xem được bảng qua `npm run db:studio`. Công thức tài chính khớp golden vectors. | Unit test công thức vay & scoring, integration test SQLite/Prisma. |
| **P03 Danh tính, KYC & Chứng từ** | Đăng nhập ví Freighter (challenge-response), phân quyền vai trò, consent, upload chứng từ cách ly (mã hóa AES-256-GCM), hàng chờ Reviewer duyệt KYC và chứng từ điện/nước/học phí. | P02, D08 | Người dùng ký thử thách bằng Freighter Testnet, reviewer duyệt được hồ sơ thử và cấm tự duyệt hồ sơ mình. | Replay nonce, sai vai trò, upload sai định dạng, audit log (T01–T02). |
| **P04 Smart Contract & Oracle** | Hoàn thiện `contracts/reputation` (SBT Registry) và `contracts/escrow` trên Soroban Testnet; tích hợp Oracle ký xuất bản điểm tín nhiệm từ kết quả đã duyệt (chặn nếu thiếu bằng chứng/policy). | P02–P03, D02–D07, D11 | Deploy 2 contract lên Stellar Testnet, lưu ID vào `.env`. Gọi thử xuất bản SBT và mô phỏng vòng đời Escrow thành công. | Rust unit test, Testnet deploy & gọi thử cross-contract (T03–T06). |
| **P05 Luồng vay & Đối soát** | API tạo bản nháp vay, prepare/submit XDR (`OPEN`, `CANCEL`, `FUND`, `ACCEPT`, `REPAY`, `REFUND`), worker nhẹ quét sự kiện ledger đối soát số dư và cập nhật điểm sau khi tất toán. | P03–P04, D01/D05/D11 | Chạy trọn luồng Testnet từ tạo khoản -> lender cấp vốn -> giải ngân -> trả nợ -> tất toán và xử lý trễ/hoàn vốn. | Kiểm tra trùng lệnh (`Idempotency-Key`), trả lẻ/trả trước, hoàn vốn quá hạn (T07–T08). |
| **P06 Giao diện Fintech & Demo** | Hoàn thiện giao diện tiếng Việt cho Borrower, Lender, Reviewer; bảng mô phỏng khoản vay & giải thích điểm tín nhiệm dễ hiểu; kiểm thử E2E trên Stellar Testnet và hoàn tất tài liệu demo. | P05, N02, N05 | Demo chạy mượt trên Windows với ví Freighter Testnet, có hướng dẫn thao tác cho người mới. | Kiểm thử luồng E2E Testnet với ví thật và tài liệu nghiệm thu (T09–T11). |

## Phần mở rộng sau MVP (Không bắt buộc cho bản demo đồ án/Ideathon)

- Chuyển Prisma sang PostgreSQL + lưu file S3/R2 + Cloud KMS cho môi trường production.
- Nghiên cứu tích hợp cổng Anchor (SEP-24/SEP-10) chuyển đổi VNĐ <-> USDC và đánh giá hồ sơ Sandbox theo Nghị định 94/2025/NĐ-CP (T12).

## Nghiệm thu P01

- Đã hoàn tất khởi tạo workspace không cần Docker (`npm` workspaces: `packages/shared`, `apps/api`, `apps/web`, `contracts/reputation`, `contracts/escrow`), script đa nền tảng `scripts/setup.mjs`, `scripts/prisma.mjs`, `scripts/smoke.mjs` và workflow `.github/workflows/ci.yml`.
- Đã kiểm chứng thực tế trên máy: `npm run setup`, `npm run db:validate`, `npm run lint`, `npm test` (9/9 test đạt), `npm run build`, `npm run smoke` (Web 3000 + API 3001 + SQLite + Stellar Testnet RPC ledger `6023615`) và `cargo fmt`/`clippy`/`cargo test`/`stellar contract build` cho 2 tệp Wasm. Xem chi tiết tại [TASKS.md](../TASKS.md).

## Kiểm tra giao diện mô phỏng của P06

- Đã thử luồng mẫu với bản build Web, API và SQLite tạm qua hai phiên người dùng. Điểm tín nhiệm và hạn mức dùng các tình huống mẫu riêng. Nghiệm thu đầy đủ P06 cần luồng giao dịch trên Stellar Testnet theo bảng trên.
- Trên Chromium, điều hướng hiển thị bốn cột ở 1440 px và hai cột ở 390 và 320 px. Trang không cuộn ngang ở các kích thước này và phím Tab hiển thị chỉ báo focus tại liên kết đầu tiên.
- Đã thử đăng ký người vay và người cho vay, đăng nhập người duyệt, nộp và bổ sung chứng từ, xác minh và khôi phục hồ sơ sau khi đăng nhập lại. Kiểm tra tiếp từ đăng yêu cầu đến hoàn vốn qua ba phiên Chromium độc lập. API có kiểm thử riêng cho quyền truy cập và vòng đời phiên.
- Kiểm tra luồng Xưởng in Mộc trên bản build với SQLite và ba phiên Chromium. Trình kiểm thử mô phỏng tiện ích ví, tạo chữ ký Ed25519 theo SEP-53 để API xác minh, nộp đủ năm chứng từ, duyệt, xem điểm 89/100 và đăng yêu cầu 3.000.000 tVND. Người cho vay nhìn thấy yêu cầu và hạng tín nhiệm. Trang với bảng kết quả và lịch trả mở ở 390 px không cuộn ngang ngoài vùng bảng.

## Kiểm tra cấp vốn và giải ngân trên Testnet

- Đã build và triển khai Escrow, dùng SAC TVND với hai tài khoản thử nghiệm có trustline riêng. Kịch bản API chạy từ liên kết ví và nộp hồ sơ qua đăng yêu cầu, giữ chỗ, ký cấp vốn và ký nhận. Kiểm tra sổ cái cho thấy vốn đã khóa rời ví lender, vẫn chưa có ở ví borrower cho đến khi giao dịch nhận được xác nhận. Kiểm tra sai vai ở hai bước ký. Báo cáo này xác nhận phần đầu P05. Trả nợ, SBT và nghiệm thu đầy đủ P04–P06 vẫn theo bảng lộ trình.

## Kiểm tra trả góp và tất toán trên Testnet

- Đã triển khai hợp đồng v2 và chạy một khoản mới bằng hai ví thử nghiệm, từ cấp vốn, giải ngân đến trả ba kỳ. Kiểm tra gốc, lãi và số dư trên Stellar sau kỳ cuối. Lịch trả và trạng thái tất toán đã xuất hiện cho cả hai bên. Phạm vi kiểm tra cho phép trả các kỳ liên tiếp giữ nguyên lịch gốc và lãi. Nghiệm thu các luồng trả lẻ, quá hạn và SBT theo lộ trình riêng.
