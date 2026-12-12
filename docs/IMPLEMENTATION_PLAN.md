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

- Bản thử với SQLite hiện có giữ được ca Xưởng in Mộc. Kiểm tra React qua DOM xác nhận người duyệt mở và thu gọn đủ năm chứng từ mẫu, người vay chuyển được sang trang tín nhiệm riêng. Kiểm tra API trên bản demo tải một ảnh vào mục chứng từ tự đặt tên, gửi hồ sơ và tải đúng nội dung qua phiên người duyệt.

- Kiểm tra giao diện ảnh trên Edge của bản demo, gồm trang vào và trang khoản vay ở 390 px và 1440 px. Kiểm tra DOM xác nhận ba lựa chọn duyệt đổi trạng thái chọn và màu nút lưu tương ứng.

- Edge tải đủ bốn ảnh WebP trên bản demo. Kiểm tra khu vực tính thử ở 390 và 1440 px, chuyển hai chế độ, mở trường dữ liệu nâng cao và mở trang kỹ thuật từ chân trang.

- Kiểm tra danh sách chứng từ của Xưởng in Mộc trong phiên Người duyệt trên Edge ở 390 và 1440 px. Xác nhận năm nút xem mẫu, thao tác chuyển giữa hai bản xem, nhãn trạng thái và đường dẫn tải tệp đính kèm.

## Kiểm tra cấp vốn và giải ngân trên Testnet

- Đã build và triển khai Escrow, dùng SAC TVND với hai tài khoản thử nghiệm có trustline riêng. Kịch bản API chạy từ liên kết ví và nộp hồ sơ qua đăng yêu cầu, giữ chỗ, ký cấp vốn và ký nhận. Kiểm tra sổ cái cho thấy vốn đã khóa rời ví lender, vẫn chưa có ở ví borrower cho đến khi giao dịch nhận được xác nhận. Kiểm tra sai vai ở hai bước ký. Báo cáo này xác nhận phần đầu P05. Trả nợ, SBT và nghiệm thu đầy đủ P04–P06 vẫn theo bảng lộ trình.

- Trên Stellar Testnet, thử bộ registry v1 và Escrow v3 riêng bằng tài khoản và TVND thử. Ca Xưởng in Mộc đăng chứng thực phiên bản 1, khóa đủ 3.000.000 TVND, giải ngân qua hai ví riêng, trả được ba kỳ và chuyển sang `SETTLED`. Registry ghi phiên bản 4 sau đối soát. Giao dịch tất toán: `32f651b1ff35630121c6fd5cb50bfd7317c9559ffd154c00886f14e813336199`.

## Kiểm tra trả góp và tất toán trên Testnet

- Đã triển khai hợp đồng v2 và chạy một khoản mới bằng hai ví thử nghiệm, từ cấp vốn, giải ngân đến trả ba kỳ. Kiểm tra gốc, lãi và số dư trên Stellar sau kỳ cuối. Lịch trả và trạng thái tất toán đã xuất hiện cho cả hai bên. Phạm vi kiểm tra cho phép trả các kỳ liên tiếp giữ nguyên lịch gốc và lãi. Nghiệm thu các luồng trả lẻ, quá hạn và SBT theo lộ trình riêng.
- Giao diện người vay dùng dữ liệu tất toán Testnet đã đối soát để hiển thị lịch sử hoàn trả, gồm ngày tất toán, thời điểm trả từng kỳ và biên nhận sẵn có. Lịch sử xuất hiện ngay ở màn hình tạo yêu cầu tiếp theo theo mục 3.3.1 của báo cáo Fintech. Kiểm tra giao diện build bằng phiên Xưởng in Mộc đã tất toán, xác nhận khoản gốc 3.000.000 TVND, ba kỳ trả và biểu mẫu tạo yêu cầu mới cùng hiển thị.
- Kiểm thử tích hợp đánh giá lại sau tất toán và kiểm tra giới hạn trong báo giá kế tiếp. Ca Xưởng in Mộc có một kỳ trả vào 00:00 ngày sau hạn và hai kỳ đúng hạn. Hồ sơ tăng từ 86 lên 90 theo S3, vẫn hạng A và hạn mức ba tháng là 7.940.000 tVND. Điểm ban đầu áp dụng mức trung tính 2/5 cho khắc phục quá hạn khi chưa có lịch sử vay, thay cho số 89/100 trong bản mẫu trước.
- Ca Xưởng in Mộc đi qua 94 điểm trước khi kỳ thứ hai quá hạn, 81 điểm trong 30 ngày đầu, 79 điểm ở ngày 31, và 89 điểm sau khi trả bù lúc khoản vay vẫn còn kỳ tiếp theo. Sau khi trả đúng hạn kỳ cuối, điểm là 90/100. Kịch bản chặn báo giá khi còn kỳ quá hạn và kiểm tra lại báo giá sau tất toán.
- Kiểm tra tích hợp hàng chờ nợ xấu ở mốc 23:59:59 ngày 90 và 00:00:00 ngày 91 theo giờ Việt Nam. Sau khi đối soát trả bù kỳ quá hạn lâu nhất, khoản rời hàng chờ nếu các kỳ còn thiếu đều dưới 91 ngày. Phiên người vay và người cho vay bị từ chối truy cập hàng chờ.
- Kiểm tra trên SQLite quy trình hai vai từ kết quả thẩm định đến xác nhận `DEFAULTED`. Kiểm tra quyền và dữ liệu quyết định, từ chối kết quả cũ sau khi trả bù, chặn xác nhận khi đối soát chưa khả dụng hoặc có giao dịch đang chờ, và từ chối xác nhận lặp.
- Kiểm tra luồng quỹ mô phỏng từ `DEFAULTED` tới duyệt chi, chốt tháng và chi trên SQLite. Ca dư gốc 1.500.000 tVND chi 450.000 tVND, số dư quỹ sau chi là 9.550.000 tVND. Quy tắc phân bổ theo tỷ lệ khớp bộ số trong báo cáo Fintech.
- Kiểm tra xác minh 4 tháng theo số tiền thực tế và lưu báo giá hai kỳ hạn độc lập. Ca Xưởng in Mộc giữ hạn mức 7.940.000 tVND ở 3 tháng và lưu thêm hạn mức 10.000.000 tVND ở 6 tháng.
- Kiểm tra với dữ liệu ledger mô phỏng rằng khoản 3.000.000 tVND đổi sang chờ hoàn vốn khi khả năng trả giảm. Xác nhận bản giao dịch giải ngân chuẩn bị trước đó bị chặn khi gửi qua API và cả hai đường hoàn vốn giữ nguyên số vốn đầy đủ.
- Kiểm tra hủy giữ chỗ trước khóa vốn và chống giữ lặp trên cùng yêu cầu. Người cho vay khác có thể tiếp quản trong thời hạn đăng còn lại. Ca ledger mô phỏng giữ lượt chờ đến khi giao dịch chuẩn bị hết hiệu lực.
- Kiểm tra mô phỏng trả thêm 500.000 tVND theo ví dụ Fintech. Lãi phát sinh 9.912 tVND, gốc giảm 490.088 tVND và dư gốc còn 1.519.846 tVND. Lịch gốc và lịch mới đọc lại được trên SQLite, lịch Escrow giữ trạng thái đã đối soát.
- Kiểm tra dời lịch trong mô phỏng qua ba vai trên SQLite. Hai lượt xác nhận giữ lịch cũ, lượt thứ ba áp dụng lịch mới và lưu khoản quá hạn từ lịch gốc. Một lần thanh toán được ghi nhận trong lúc chờ vô hiệu hóa đề xuất dựa trên dư nợ cũ.
- Bổ sung worker đối soát nền (`apps/api/src/reconcileWorker.ts` + `TestnetLoanEscrow.reconcileAll()`) chạy theo `RECONCILE_INTERVAL_MS` khi bật `SETTLEMENT_MODE=TESTNET`, có khóa chống chồng chéo và kiểm thử đơn vị (`apps/api/test/reconcileWorker.test.ts`). Đã triển khai mới SAC `TVND`, `reputation` và `escrow` v3 trên Stellar Testnet và xác nhận bằng `npm run smoke` (`asset=TVND`, `db=true`, `rpc=true`, ledger `6195486`), `npm run lint`, `npm test` (18/18 shared, 9/9 api) và `npm run build`.
- Chạy kiểm thử E2E ca **Xưởng in Mộc** trên deployment Testnet mới (khóa `3.000.000 TVND` trong `5,64s`, giải ngân `5,12s` phí `0.0038010 XLM`, trả 3 kỳ `2,54–2,83s` phí `0.0064–0.0090 XLM`, tx tất toán `8a8223989cc8f6022a0aab05fa0b6b3d70e04fe54f38276a97f41ebe1b192276`, SBT nâng phiên bản `1 → 4`). Cập nhật FE chuẩn Swiss Fintech, hiển thị số dư `TVND`/`XLM` trực tiếp trên `WalletPanel` và đồng bộ nhãn `Cấp vốn Testnet`.

## Kiểm tra Tổng quan và xem giao dịch

- Chạy Chrome trên bản build với dữ liệu API và Freighter giả lập. Kiểm tra người vay và người duyệt tại 390 px, người cho vay và quản lý rủi ro tại 1440 px. Cả bốn vai trò mở đúng Tổng quan và không có cuộn ngang toàn trang ở kích thước đã thử.
- Kiểm tra ca người vay đọc cảnh báo thiếu trustline, mở hộp xem giải ngân với phí 12.000 stroop, rồi đóng hộp. API gửi giao dịch không được gọi. Ca tích hợp API kiểm tra địa chỉ nhận và phí trong phản hồi chuẩn bị hoàn vốn.
- Build và lint đạt. Kiểm thử dùng chung đạt 18/18, API đạt 8/9. Ca tạo SQLite mới của Prisma vẫn báo lỗi schema engine trong môi trường kiểm tra. Chưa dùng Freighter thật để ký Testnet trong lượt kiểm tra này.

## Kiểm tra cài đặt SQLite lần đầu

- Trên Linux, tái hiện lỗi schema engine với tệp SQLite chưa tồn tại và xác nhận Prisma đồng bộ thành công khi tệp rỗng đã được tạo. Áp dụng cơ chế chuẩn bị tệp sẵn có cho lệnh `db push` trên các hệ điều hành.
- Sau bản sửa, `npm test` đạt 18/18 kiểm thử dùng chung và 9/9 kiểm thử API, gồm ca tạo SQLite mới tại đường dẫn có khoảng trắng và ký tự `&`. Kiểm tra dùng cơ sở dữ liệu tạm.

## Kiểm tra làm mới khi quay lại tab

- Dùng sự kiện focus, visibility và bộ hẹn giờ giả lập để kiểm tra bỏ qua tab ẩn, gộp các tín hiệu đến khi yêu cầu đang chạy, tiếp tục tải khi tab hiện và hủy yêu cầu cùng bộ hẹn giờ khi rời màn hình.
- Kiểm tra kiểu và bản build của workspace. Chưa chạy lại giao dịch đầu cuối bằng Freighter trên Testnet cho thay đổi này.
