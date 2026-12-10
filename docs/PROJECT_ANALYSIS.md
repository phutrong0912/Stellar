# Phân tích dự án

## Phạm vi có trong nguồn

[STELLAR.md](../STELLAR.md) Chương 1 và các hình 1–6 trình bày bối cảnh tiếp cận tín dụng và số hóa thanh toán ở Việt Nam. Các số liệu khảo sát có mẫu số và cách phân nhóm khác nhau, dùng cho bối cảnh. Chương 2 và hình 7–9 mô tả kiến trúc Hybrid, xác minh chứng từ, Oracle, SBT, Stellar, Escrow, Anchor/Pool và quản lý khóa. Chương 3 mô tả phân khúc, hai luồng người dùng, các nhánh sự cố và đề mục phí/quỹ/hạn mức. Chương 4 và phần SWOT lặp lại mô tả lợi ích và rủi ro. Chương 5 nêu hướng MVP, Anchor, Sandbox sau Ideathon, vai trò đội ngũ và demo Testnet ở mức đề mục. Các bản diễn giải phía cuối bổ sung bảng thao tác người dùng, selfie, lựa chọn ví, danh mục dữ liệu và các biến thể khớp vốn, lãi, xử lý nợ xấu.

Mục tiêu là cấp thêm cơ sở đánh giá cho sinh viên, người trẻ mới đi làm và lao động tự do thiếu lịch sử tín dụng hoặc tài sản bảo đảm. Người vay đăng ký, xác minh hồ sơ, liên kết ví, gửi bằng chứng, nhận kết quả, đề nghị vay và ký trả từng kỳ. Người cho vay xem điều khoản và tín nhiệm, tự quyết định, ký cấp vốn, theo dõi và nhận gốc/lãi. Đội vận hành xác minh hồ sơ và đối soát, Oracle ký chứng thực, bên cung cấp chứng từ xác nhận tính chính chủ và ngày thanh toán, Anchor dự kiến hỗ trợ chuyển đổi fiat. Escrow áp dụng các điều kiện đã chốt. Không có cam kết lợi nhuận hoặc hoàn vốn.

## Ghi nhận rà soát trạng thái ban đầu

- Trước khi điều chỉnh kiến trúc, [TASKS.md](../TASKS.md) từng đánh dấu hoàn tất P01 nhưng repository thực tế chưa có mã nguồn (`apps/`, `packages/`, `contracts/`). Đợt rà soát này chuẩn hóa lại tài liệu, đơn giản hóa hạ tầng phát triển để phù hợp đội ngũ Fintech và lập trình viên mới dùng Windows (không cần Docker), đồng thời khởi tạo và xác minh thực tế P01.

## Quyết định đề xuất cần phê duyệt

| ID | Điểm chưa thống nhất hoặc còn thiếu | Thiết kế đề xuất và điều kiện |
| --- | --- | --- |
| D01 | Lender chọn trực tiếp hay khớp tự động theo Pool, có nhiều lender hay một | Một lender do chính họ chọn, cấp đủ vốn một lần theo khoản. Giữ trạng thái hết hạn thiếu vốn khi chưa có khoản cấp đủ. Pool chung, phần vốn lẻ và khớp tự động cần quyết định riêng. |
| D02 | Công khai hash hoặc cả score, SBT vừa bất biến vừa phải cập nhật | Thiết kế SBT dạng sổ đăng ký phi chuyển nhượng, giữ lịch sử phiên bản và con trỏ phiên bản hiện hành. Với Testnet dùng ví thử tách biệt cùng bằng chứng thử và trường eligibility tối thiểu gồm mức có thể so sánh với ngưỡng, hạn mức và thời hạn nếu chính sách cho phép. Công khai điểm số chính xác gắn ví cần phê duyệt riêng. |
| D03 | Điểm, ngưỡng, chất lượng chứng từ, cách tính hạn mức theo ba tháng | Dùng mô hình theo quy tắc có phiên bản, chống tính trùng nghĩa vụ, lưu lý do và nguồn. Cần duyệt trọng số, thang điểm, ngưỡng, công thức và dữ liệu tối thiểu. Chi tiêu đã xác minh và khả năng hoàn trả cần đánh giá riêng. Bằng chứng thiếu hoặc bị từ chối không tạo điểm hay hạn mức mặc định. |
| D04 | Lãi mong muốn hoặc điều chỉnh theo rủi ro/mức dùng vốn, chưa có công thức | Đề xuất chốt lịch gốc/lãi cố định trước khi ký, dùng lãi đơn, quy ước ngày và phân bổ được duyệt. Thuật toán giá động, phí và quỹ cần chính sách riêng. |
| D05 | Tự giải ngân hoặc người vay có thể không nhận, chưa có thời hạn | Người vay ký nhận sau khi có đủ vốn. Nếu không nhận, bất kỳ ai có thể kích hoạt hoàn tiền về ví lender đã ghi cố định sau thời hạn. Cần duyệt thời gian chờ, rút yêu cầu và quy tắc kiểm tra lại tín nhiệm. |
| D06 | Trễ hạn, nợ xấu, gắn nhãn vĩnh viễn, thu hồi và bù lỗ | Ghi nhận mốc khách quan theo lịch và grace period đã duyệt, cho phép hoàn trả sau trễ/vỡ nợ, giữ lịch sử và hỗ trợ khiếu nại/chứng thực thay thế off-chain. Quyền chặn chỉ trong hệ thống theo chính sách. Tự trích quỹ, thu hồi nợ và nhãn công khai vĩnh viễn chờ duyệt. |
| D07 | USDC/VNDt, định danh issuer, cơ chế classic Payment hay Soroban | Dùng một Stellar Asset Contract (SAC) được ghim theo cấu hình Testnet. Mọi dòng tiền khoản vay đi qua Soroban. Anchor/SEP và lựa chọn tài sản chính thức phụ thuộc đối tác, sandbox và pháp lý. |
| D08 | Phạm vi định danh, người dùng đủ điều kiện, đăng nhập, vận hành | Đề xuất phiên web liên kết ví qua thử thách chữ ký, KYC borrower tách riêng, phân quyền nhân sự theo nhiệm vụ. Cần quyết định độ tuổi, cư trú, KYC lender, duyệt vai trò, xử lý mất ví và SLA lưu/xóa hồ sơ. |
| D09 | Số liệu về khoảng 3–5 giây, phí, thử nghiệm toàn cầu và tuân thủ | Đo phí nền, phí tài nguyên và độ trễ đầu cuối trên Testnet. Phạm vi MVP là môi trường kỹ thuật thử nghiệm. Việc kết nối người dùng thật, thanh toán xuyên biên giới và Sandbox pháp lý cần đánh giá riêng. |
| D10 | Nguồn chứng từ từ chối chia sẻ | Nếu không có API chính thức, chỉ chấp nhận kiểm tra thủ công qua kênh xác thực được duyệt. OCR hỗ trợ trích xuất. Giữ trạng thái thiếu bằng chứng nếu không kiểm chứng được. |
| D11 | Phí, nợ quá hạn, trả trước, phân bổ và dư nợ đồng thời | MVP chưa thu phí nghiệp vụ. Đề xuất ưu tiên kỳ cũ theo lịch, trong kỳ gốc trước lãi, giữ tổng lãi cố định khi trả trước và giới hạn một khoản đang mở theo ví. Cần phê duyệt quy tắc trả trước, grace period, dư nợ theo người và quyền xử lý tranh chấp. |
| D12 | Hạ tầng phát triển ban đầu yêu cầu Docker, PostgreSQL, NestJS, MinIO, KMS quá phức tạp cho nhóm Fintech và thành viên IT mới dùng Windows | Đã điều chỉnh stack phát triển cục bộ sang **Zero-Docker**: dùng `npm` workspaces (có sẵn theo Node.js), **React + Vite**, **Express + TypeScript**, **SQLite + Prisma** (mở xem trực tiếp bằng Prisma Studio, không cần cài PostgreSQL hay Docker), lưu chứng từ cục bộ có mã hóa qua adapter, gom logic tài chính/chấm điểm thuần TypeScript vào `packages/shared` để nhóm Fintech dễ đọc và kiểm thử. Khi triển khai môi trường thật có thể chuyển Prisma sang PostgreSQL, S3 và KMS mà không thay đổi nghiệp vụ lõi. |

## Hồ sơ và duyệt chứng từ mẫu

Triển khai trước phần tiếp nhận và duyệt theo D08 và D10 với dữ liệu giả lập có sẵn, khi chính sách tín nhiệm còn chờ Fintech. Các nhóm hồ sơ mẫu phục vụ kiểm thử luồng. Danh mục chứng từ mẫu không đặt điều kiện đủ để xét vay. Người vay và người cho vay tự đăng ký tài khoản bằng tên đăng nhập và mật khẩu. Nhóm dự án cấp tài khoản người duyệt qua lệnh nội bộ. Hồ sơ và số dư mẫu thuộc tài khoản. Các hồ sơ cũ giữ nguyên trong cơ sở dữ liệu và cần tạo lại qua tài khoản để dùng giao diện mới. Xác minh ở đây là quyết định mô phỏng, tách khỏi KYC thật và xác thực chứng từ bên thứ ba.

Sau khi có yêu cầu bổ sung, người nộp phải thêm ít nhất một chứng từ trước khi gửi lại. Nếu nộp lại một loại chứng từ, hệ thống giữ bản trước để tra lịch sử và đánh dấu đã được thay thế.

## Công thức khoản vay tVND đã xác nhận cho bản thử

Đối chiếu phản hồi Fintech trong “Trả lời các câu hỏi.docx”, mục 3–5 và ca 9.1–9.3. Công thức mới cho mô phỏng Web dùng số thấp hơn giữa bình quân và trung vị thu nhập ròng từ kỳ đã được chọn và xác minh. Mức trả tối đa mỗi tháng là số nhỏ nhất trong 30% thu nhập ròng, 70% dòng tiền còn lại, và 50% thu nhập ròng trừ nợ đang trả, với sàn bằng 0. DTI chia nợ đang trả cho thu nhập ròng trước khi trừ nợ. Hạng A/B/C áp dụng mức tối thiểu 500.000 tVND, trần 10/5/2 triệu, kỳ hạn 1–6/1–3/1–3 tháng và lãi năm 12%/15%/18%. Hạng D không đề xuất vay. Hạng B cần xác minh bổ sung; hạng C cần thẩm định thủ công.

Lịch trả góp dùng dư nợ giảm dần, lãi tháng bằng lãi năm chia 12, phí dịch vụ bằng 0. Ngày đến hạn bám ngày giải ngân, điều chỉnh về cuối tháng khi cần. Gốc và lãi hiển thị theo số nguyên tVND, kỳ cuối tất toán toàn bộ gốc còn lại. Tính toán trên Web dùng dữ liệu giả lập. Mô phỏng này độc lập với hàm lãi đơn dùng cho contract hiện tại.

### Bổ sung theo PDF phản hồi Fintech

Áp dụng phản hồi PDF mục 1–4 cho mô phỏng Testnet. Chọn tối đa 6 tháng đã kết thúc gần nhất, liên tục và đã xác minh, yêu cầu tối thiểu 3 tháng. Lấy số thấp hơn giữa bình quân và trung vị thu nhập, số cao hơn giữa bình quân và trung vị chi phí, và khoản nợ cao nhất trong các kỳ của khoản vay dự kiến. Khi các phép tổng hợp ra phần lẻ nhỏ hơn 1 tVND, dùng số nguyên thận trọng là làm tròn thu nhập xuống và chi phí lên. Dữ liệu nợ được cung cấp theo kỳ, giá trị chưa xác minh không được coi là nợ bằng 0.

Hạn mức và tiền yêu cầu vay làm tròn xuống hàng nghìn, với ngưỡng tối thiểu 500.000 tVND. Điểm chi tiết dùng chung cho ba nhóm sau khi dữ liệu từng nhóm được chuẩn hóa. Lịch sử không tồn tại và nghĩa vụ có tồn tại nhưng thiếu dữ liệu là hai trạng thái khác nhau. Tỷ lệ xác minh nguồn thu chỉ nhận kết quả đã cung cấp, ví dụ 100% trong ca mẫu. Khi thiếu tỷ lệ hoặc tỷ lệ dưới 80%, điểm tổng và hạng để trống. Cách xác định tử số và mẫu số vẫn chờ Fintech. Mô phỏng lấy hạng cho phép thử bảng hạn mức độc lập với quyết định đăng khoản vay.

### Đăng yêu cầu và giữ chỗ mẫu

Theo mục 3–5 của PDF phản hồi Fintech, khóa một yêu cầu khi đăng thành công theo định danh người vay. Lượt giữ chỗ hết hạn ở mốc sớm hơn giữa lúc giữ chỗ +30 phút và lúc đăng +72 giờ. Nếu chỉ hết hạn giữ chỗ, yêu cầu trở lại chờ cấp vốn. Nếu hết hạn cấp vốn, giải phóng giới hạn một yêu cầu. SQLite quản lý cập nhật trạng thái và ngăn hai người giữ cùng một yêu cầu.

### Phạm vi hồ sơ theo PDF cập nhật

- Mục 2.2–2.3 và tin nhắn Fintech đưa nhóm doanh nghiệp siêu nhỏ/mới thành lập vào cùng người hưởng lương và hộ/cá nhân kinh doanh. Mô tả tại mục 3.3.1 vẫn ghi hai lựa chọn. Danh mục demo theo xác nhận mới và hiển thị ba nhóm.
- Ca Xưởng in Mộc dùng ba tháng thực thu, giá vốn, chi phí vận hành, thuế và nợ mẫu. Công nợ và giá trị hóa đơn chưa thu được dùng để đối chiếu. Điểm định tính do ca mẫu cung cấp. Mục chưa từng vay dùng 5/10 làm giả định minh họa, cần xác nhận khi chuyển sang chính sách chung. Lãi suất, phí và hạng được phép đăng tiếp tục theo phạm vi mô phỏng đã có.
- Freighter/Varial ký thông điệp SEP-53 để liên kết địa chỉ Testnet với tài khoản. Dữ liệu hồ sơ, điểm demo, yêu cầu và dòng tiền mẫu lưu cục bộ. Phát hành SBT, ký giao dịch cấp vốn Soroban và giải ngân thuộc các pha tích hợp sau.

Luồng hiện dùng `applicantId` của hồ sơ giả lập như định danh KYC và phiên mẫu để xác nhận điều khoản. An và Bình lấy hạng từ các ca PDF có tỷ lệ xác minh 100%; Chi chưa có tỷ lệ tương ứng để đăng. Chứng nhận giả lập tính từ lúc hồ sơ mẫu được xác minh và hiệu lực 30 ngày. Dữ liệu nợ định kỳ của hai ca đã biết có cùng mức trong các kỳ mô phỏng. Không chuyển các giả định này sang hồ sơ thật hoặc thao tác Stellar.

### Khóa và hoàn vốn mô phỏng

Theo mục 5 của PDF phản hồi Fintech, chỉ người đang giữ chỗ được xác nhận điều khoản và khóa toàn bộ vốn trước hạn. Sau khi khóa, thời hạn xác nhận là 24 giờ tính từ thời điểm khóa, kể cả khi mốc đó vượt 72 giờ chờ vốn. Người vay hủy hoặc hết 24 giờ sẽ chuyển khoản sang `REFUND_PENDING`. Khi hoàn vốn mô phỏng thành công, khoản chuyển sang `REFUNDED`, toàn bộ gốc được trả về bên đã khóa và giải phóng giới hạn một khoản đang mở.

Mỗi định danh có số dư mẫu ban đầu 10.000.000 tVND. Phiên đã khóa vốn chủ động kích hoạt hoàn trên màn hình mẫu. Số dư, giao dịch khóa/hoàn và trạng thái được cập nhật trong cùng giao dịch SQLite. Ký bằng ví và giải ngân thuộc bước nối Stellar. Kiểm tra lại hạn mức trước giải ngân vẫn chờ Fintech xác nhận.

### Kết nối Escrow Testnet

Thiết lập một SAC từ tài sản giả lập TVND. Ứng dụng kiểm tra lại kết quả và hạn mức của ca mẫu trước khi bên cho vay khóa vốn và trước khi bên vay ký nhận. Khóa xác thực Testnet chỉ cấp chứng thực ngắn hạn cho bộ điều khoản ghim vào hợp đồng, ví và số tiền. SBT và quy trình thẩm định sản xuất cần hoàn thiện ở giai đoạn tiếp theo. Hợp đồng chuyển toàn bộ tài sản về đúng ví đã ghim khi giải ngân hoặc hoàn vốn. SQLite chỉ ghi nhận chuyển trạng thái sau khi đọc được dữ liệu hợp đồng.

Lịch trả góp trên Testnet lấy số gốc và lãi từ công thức dư nợ giảm dần đã dùng cho hồ sơ mẫu. Hợp đồng phiên bản 2 cam kết danh sách kỳ ngay khi cấp vốn. Demo cho phép trả sớm theo thứ tự và thu đúng số đã cam kết của kỳ. Điều chỉnh lãi khi trả trước, trả một phần và phí quá hạn cần chính sách riêng. Khoản trên hợp đồng phiên bản 1 tiếp tục giữ trạng thái đã ghi trên hợp đồng đó.

## Rủi ro quyết định phạm vi

Rủi ro chính gồm hóa đơn giả hoặc trùng, bất công với người có ít dữ liệu, tái nhận dạng qua ví và lịch sử giao dịch, mất khóa ví, Oracle bị chiếm quyền, trustline/issuer khóa tài sản, lỗi số học và phân kỳ dữ liệu sau RPC gián đoạn hoặc Testnet reset. Khả năng cung cấp dữ liệu của đối tác, Anchor và xử lý nợ hợp pháp chi phối khả năng triển khai thực. Xem [thiết kế bảo mật](SECURITY_DESIGN.md) và [tiêu chí kiểm thử](TESTING_PLAN.md).
