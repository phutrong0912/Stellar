# Yêu cầu hệ thống

**Nguồn** là yêu cầu hoặc hướng được mô tả trong [STELLAR.md](../STELLAR.md). **Đề xuất** là cách thực hiện hoặc tiêu chí bổ sung cần duyệt. Các mã D tham chiếu [bảng quyết định](PROJECT_ANALYSIS.md).

| ID | Yêu cầu nguồn | Tiêu chí thiết kế và nghiệm thu |
| --- | --- | --- |
| F01 | §2.1–2.3, §3.3 và bảng User Flow. Đăng ký, ví Stellar không lưu ký, KYC người vay, xác nhận trustline cho tài sản | Thử thách chữ ký dùng một lần, quyền theo chủ thể và phiên. Hồ sơ cho phép theo dõi xác minh và bổ sung chứng từ. D07–D08. |
| F02 | §2.1, §2.3, §4.2.4. Thu thập chứng từ điện, nước, học phí, dữ liệu trả nợ với sự đồng ý. Xác minh, chấm điểm rồi Oracle chứng thực và ghi SBT | Chỉ dùng bằng chứng hợp lệ, lưu phiên bản/lý do, chặn nếu thiếu dữ liệu, thu hồi hoặc hết hạn. Lịch sử chứng thực có thể truy vết. D02–D03, D10. |
| F03 | §3.3 và bảng User Flow. Tạo yêu cầu với số tiền, thời hạn, mục đích, điều khoản lãi và lịch trả. Lender xem yêu cầu và tự quyết định | Hai bên ký cùng phiên bản điều khoản. Chỉ hiển thị dữ liệu được duyệt, lưu mục đích chi tiết off-chain. D01–D04. |
| F04 | §2.2, §3.2–3.3. Khóa vốn, kiểm tra đủ điều kiện, chuyển ví borrower, xử lý thiếu vốn hoặc không nhận | Escrow thực thi theo trạng thái, số tiền và deadline. Hoàn vốn cho lender nếu hết hạn nhận. D05, D07. |
| F05 | §3.3 và mô hình cuối tệp. Trả gốc/lãi định kỳ, phân bổ và dùng lịch sử để đánh giá tiếp | Khoản trả do borrower ký và được đối soát từ sự kiện. Kiểm thử trả một phần, trả trước, trả thừa, trễ và vỡ nợ. D06, D11. |
| F06 | §2.2, Chương 5 và hình 7–9. Anchor nạp/rút, Pool, phí/quỹ và xử lý nợ xấu được nêu ở nhiều mức chi tiết | Nghiên cứu Anchor và xác nhận pháp lý. Pool chung, phí, quỹ và quy trình thu hồi cần chính sách trước khi triển khai. D01, D06–D07. |
| N01 | §2.3 và danh mục dữ liệu §7. Tách PII, khóa và chứng từ khỏi chuỗi, bảo vệ khóa vận hành | Kiểm tra calldata, events, log và API theo danh mục trường cho phép. Phân quyền, mã hóa và tách signer. |
| N02 | §2.2, §4.1–4.2. Minh bạch, tốc độ, phí phù hợp vay vi mô | Đo tỷ lệ xác nhận, độ trễ p50/p95, phí XLM thực tế, ngân sách tài nguyên và độ trễ indexer. Chốt ngưỡng trước nghiệm thu. |
| N03 | §3.2, §4.2. Xử lý rủi ro vận hành và giao dịch | Đề xuất replay an toàn, cảnh báo lệch ledger, restore TTL, backup/restore và công bố mốc dữ liệu đồng bộ. |
| N04 | Chương 5 và yêu cầu workspace. Demo Testnet, bảo mật và truy vết | Dữ liệu thử phi cá nhân, build tái lập, bằng chứng kiểm thử, điều kiện phê duyệt trước khi viết mã hoặc mở rộng môi trường. |
| N05 | §3.3, §4.2. Hỗ trợ người ít kinh nghiệm Web3 | Đề xuất UI tiếng Việt, thiết bị di động và bàn phím, tóm tắt điều khoản và phí trước ký, trạng thái chờ rõ ràng. |

Vai trò API dự kiến gồm `BORROWER`, `LENDER`, `REVIEWER`, `OPERATOR` và principal dịch vụ `ORACLE`. Một tài khoản có thể có nhiều vai trò nếu được duyệt, và quy tắc loại trừ tự tài trợ áp dụng mỗi khoản. Mọi quyền tác động tài sản dựa trên chữ ký ví và điều kiện contract. Ma trận kiểm thử nằm tại [TESTING_PLAN.md](TESTING_PLAN.md).
