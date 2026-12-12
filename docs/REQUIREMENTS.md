# Yêu cầu hệ thống

**Nguồn** là yêu cầu mô tả trong [STELLAR.md](../STELLAR.md). **Đề xuất** là cách triển khai đã điều chỉnh để vừa đáp ứng đầy đủ yêu cầu kỹ thuật vừa dễ phát triển trên Windows không cần Docker. Các mã D tham chiếu [bảng quyết định](PROJECT_ANALYSIS.md).

| ID | Yêu cầu nguồn | Tiêu chí thiết kế và nghiệm thu |
| --- | --- | --- |
| F01 | §2.1–2.3, §3.3 và bảng User Flow. Đăng ký, ví Stellar không lưu ký, KYC người vay, xác nhận trustline cho tài sản | Thử thách chữ ký dùng một lần qua Freighter, quyền theo chủ thể và phiên. Hồ sơ cho phép theo dõi xác minh và bổ sung chứng từ. D07–D08. |
| F02 | §2.1, §2.3, §4.2.4. Thu thập chứng từ điện, nước, học phí, dữ liệu trả nợ với sự đồng ý. Xác minh, chấm điểm rồi Oracle chứng thực và ghi SBT | Chỉ dùng bằng chứng hợp lệ, công thức minh bạch trong `packages/shared`, lưu phiên bản/lý do, chặn cấp hạn mức nếu thiếu dữ liệu, thu hồi hoặc hết hạn. D02–D03, D10. |
| F03 | §3.3 và bảng User Flow. Tạo yêu cầu với số tiền, thời hạn, mục đích, điều khoản lãi và lịch trả. Lender xem yêu cầu và tự quyết định | Hai bên ký cùng phiên bản điều khoản. Chỉ hiển thị dữ liệu được duyệt, lưu mục đích chi tiết off-chain. D01–D04. |
| F04 | §2.2, §3.2–3.3. Khóa vốn, kiểm tra đủ điều kiện, chuyển ví borrower, xử lý thiếu vốn hoặc không nhận | Escrow thực thi theo trạng thái, số tiền và deadline. Hoàn vốn cho lender nếu hết hạn nhận. D05, D07. |
| F05 | §3.3 và mô hình cuối tệp. Trả gốc/lãi định kỳ, phân bổ và dùng lịch sử để đánh giá tiếp | Khoản trả do borrower ký và được đối soát từ sự kiện. Kiểm thử trả một phần, trả trước, trả thừa, trễ và vỡ nợ. D06, D11. |
| F06 | §2.2, Chương 5 và hình 7–9. Anchor nạp/rút, Pool, phí/quỹ và xử lý nợ xấu | Nghiên cứu Anchor và xác nhận pháp lý. Pool chung, phí, quỹ và quy trình thu hồi là phần mở rộng sau MVP. D01, D06–D07. |
| N01 | §2.3 và danh mục dữ liệu. Tách PII, khóa và chứng từ khỏi chuỗi, bảo vệ khóa vận hành | Kiểm tra calldata, events, log và API không lộ PII. Mã hóa file chứng từ cục bộ, tách signer Oracle vào `.env` ngoài Git. |
| N02 | §2.2, §4.1–4.2. Minh bạch, tốc độ, phí phù hợp vay vi mô | Đo tỷ lệ xác nhận, thời gian phản hồi và phí XLM thực tế trên Testnet. |
| N03 | §3.2, §4.2. Xử lý rủi ro vận hành và giao dịch | Idempotency-Key chống gửi trùng, quét event theo checkpoint tránh ghi đè hoặc bỏ sót. |
| N04 | Chương 5 và yêu cầu workspace. Demo Testnet, bảo mật và truy vết | Dữ liệu thử phi cá nhân, cài đặt chạy được trên Windows không cần Docker (D12), có bằng chứng kiểm thử. |
| N05 | §3.3, §4.2. Hỗ trợ người ít kinh nghiệm Web3 | UI tiếng Việt trực quan, tóm tắt điều khoản và phí trước khi ký Freighter, hướng dẫn tạo ví Testnet bằng Friendbot. |

Vai trò API gồm `BORROWER`, `LENDER`, `REVIEWER` và `OPERATOR`. Ma trận kiểm thử nằm tại [TESTING_PLAN.md](TESTING_PLAN.md).

- Trang Tổng quan sau đăng nhập dùng dữ liệu theo phiên và vai trò. Người vay xem ví, hồ sơ, tín nhiệm, khoản đang mở và kỳ trả. Người cho vay xem lượt giữ chỗ, khoản chờ giải ngân hoặc hoàn vốn và kỳ nhận tiền. Người duyệt và quản lý rủi ro xem số lượng việc chờ xử lý từ các hàng chờ hiện có.

- Tổng quan, hồ sơ người vay, hàng chờ duyệt và danh sách khoản vay tự làm mới khi người dùng quay lại tab. Giao dịch Testnet đang chờ được kiểm tra định kỳ khi tab hiện. Chỉ hiển thị xác nhận khi API có dữ liệu đã đối soát.
