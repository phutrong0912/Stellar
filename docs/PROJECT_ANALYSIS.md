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

### Đánh giá lại khi đang trả nợ và sau tất toán

Mục 3.3.1 của báo cáo và các mục 1, 2, 7 của phần trả lời Fintech quy định tính lại điểm khi có lịch sử hoàn trả đã xác minh. Với các khoản Testnet có lịch đầy đủ, hệ thống đối chiếu ngày thanh toán ledger với ngày đến hạn theo giờ Việt Nam, rồi tính điểm lịch sử trả nợ bằng số kỳ đúng hạn chia tổng số kỳ nhân 10, làm tròn xuống. Một kỳ trả bù vẫn là kỳ trả trễ. Với người chưa từng vay, mục trả nợ dùng 5/10 và mục khắc phục quá hạn dùng 2/5. Khi đã hoàn thành các khoản được ghi nhận, mục khắc phục dùng 5/5. Chứng từ thanh toán định kỳ giữ ở tiêu chí riêng.

Bản thử xét các khoản đã giải ngân hoặc đã tất toán có lịch đầy đủ. Kỳ chưa trả bắt đầu vào mẫu số từ 00:00 ngày sau ngày đến hạn theo giờ Việt Nam. Khi có kỳ đang quá hạn, điểm tình trạng nợ về 0 và điểm khắc phục là 2/5 từ ngày 1 đến ngày 30, rồi 0/5 từ ngày 31. Nếu có nhiều kỳ quá hạn, dùng số ngày của kỳ trễ lâu nhất. Khi ledger xác nhận đã trả hết các kỳ quá hạn, hệ thống tính lại điểm tình trạng nợ và khắc phục, đồng thời giữ kết quả trả trễ trong lịch sử. Các đường tạo và đăng khoản mới từ chối hồ sơ còn kỳ quá hạn.

Dữ liệu ngoài nền tảng vẫn dùng lịch sử mẫu tách biệt với Testnet. Cần Fintech chốt thời gian nhìn lại, cách xác định khoản trùng với nguồn bên ngoài và cách đếm kỳ trong một giao dịch tất toán trước hạn. Quy tắc trên áp dụng cho lịch trả từng kỳ hiện có. Trả một phần và cơ cấu lịch nợ thuộc luồng riêng.

Sau khi tính lại S3, API dùng hạng mới cùng chứng từ dòng tiền, nghĩa vụ nợ đang có và kỳ hạn để tính lại báo giá. Khoản đã tất toán không làm giảm số nợ còn lại đã được khai báo ở nguồn khác. Ví dụ Xưởng in Mộc vẫn thuộc hạng A sau khi trả, nên mức 7.940.000 tVND ở kỳ hạn ba tháng giữ nguyên khi dòng tiền và nghĩa vụ nợ không đổi.

### Hàng chờ xem xét nợ xấu

Theo mục 7 trong phần trả lời của Fintech, từ ngày quá hạn thứ 91 theo giờ Việt Nam, khoản chưa trả thuộc trạng thái rủi ro `DEFAULT_REVIEW`. Hàng chờ hiển thị dư gốc, lãi theo lịch và lịch sử từng kỳ. Nhân viên thẩm định ghi kết quả, sau đó quản lý rủi ro xác nhận `DEFAULTED`. Mỗi bước yêu cầu đối soát Testnet thành công, khoản còn từ 91 ngày quá hạn và phiên bản khoản vay khớp với dữ liệu đã xem. Nếu khoản được trả bù trước khi xác nhận, hệ thống xét lại các kỳ còn thiếu và yêu cầu thẩm định lại khi phiên bản đã thay đổi. Giao dịch trả nợ đang chờ cũng chặn lưu quyết định.

Quyết định lưu ngoài chuỗi, gồm người thẩm định, người xác nhận, thời điểm, lý do, dư gốc và số ngày quá hạn tại thời điểm xác nhận. Khoản vay tiếp tục dùng trạng thái thanh toán riêng để nhận trả bù.

Chạy `npm run db:push` để áp dụng mô hình SQLite mới cho bản demo hiện có, hoặc áp dụng `008_default_decisions.sql` và `009_reserve_fund.sql` theo thứ tự cho cơ sở dữ liệu dùng bộ SQL migration. Cấp tài khoản quản lý rủi ro qua `npm run auth:create-reviewer -- <tên đăng nhập> RISK_MANAGER`. Lệnh cấp tài khoản người duyệt cũ vẫn mặc định dùng vai trò `REVIEWER`.

### Quỹ dự phòng mô phỏng

Mục 8 trong phần trả lời Fintech đặt số dư ban đầu 10.000.000 tVND. Quản lý rủi ro duyệt từng khoản đã xác nhận `DEFAULTED`. Tháng duyệt dùng giờ Việt Nam, đợt chi mở từ 00:00 ngày đầu tháng kế tiếp. Hỗ trợ tối đa 30% dư gốc, loại phần lãi. Khi chi, hệ thống đối soát lại dư gốc và tính trên mức thấp hơn giữa dư gốc lúc duyệt và lúc chi để tính đến các khoản trả bù sau duyệt trong bản thử.

Khi thiếu quỹ, phân bổ theo tỷ lệ, làm tròn xuống đến 1 tVND và chia phần dư theo phần thập phân lớn nhất, nếu bằng nhau thì theo mã khoản vay tăng dần. Duyệt chi giữ nguyên số dư. Thực hiện chi, ghi lịch sử và trừ số dư trong cùng giao dịch SQLite. Khoản trong đợt đã xử lý kết thúc ở `PAID_SIMULATED` với số chi thực tế, kể cả bằng 0 nếu hết quỹ hoặc khoản đã được trả. Phần thiếu không chuyển sang đợt sau và số nợ của người vay không bị trừ bởi khoản chi quỹ.

### Xác minh nguồn thu và hạn mức theo kỳ hạn

Theo câu 1 của PDF trả lời sáu câu hỏi, người duyệt có thể nhập số tiền khai báo, số tiền xác minh được và chi phí từ chứng từ trong 3–6 tháng liên tiếp đã kết thúc. Hệ thống tính tỷ lệ riêng từng tháng và tổng hợp dưới dạng tổng tiền xác minh chia tổng tiền khai báo. Ngưỡng 80% áp dụng cho tỷ lệ tổng hợp trong bản thử. Tỷ lệ 100% được 10 điểm, từ 90% được 8 điểm, từ 80% được 5 điểm. Dưới 80% trả về yêu cầu bổ sung và chưa xác minh hồ sơ. Các số liệu mẫu cũ được tính lại từ bộ chứng từ mô phỏng khi hồ sơ chưa có bản đối chiếu nhập tay.

Theo câu 2, lần tính báo giá thành công lưu hạn mức, điểm, hạng và thời điểm tính theo cặp hồ sơ và kỳ hạn. Bảng kết quả đã lưu dùng để tham khảo. Đăng và kiểm tra khoản vay tiếp tục dùng phép tính từ hồ sơ hiện tại. SQLite bổ sung trường nguồn thu và bảng hạn mức qua `010_monthly_income_and_limits.sql` hoặc `npm run db:push`.

Với khoản đã khóa vốn, hệ thống tính lại theo kỳ hạn và lãi suất đã ký khi tải yêu cầu, chuẩn bị giải ngân và gửi giao dịch đã ký qua API. Hạn mức mới thấp hơn số tiền vay làm khoản chuyển sang `REFUND_PENDING` và lưu hạn mức làm lý do. Hồ sơ thiếu dữ liệu hoặc hết hiệu lực chỉ bị dừng giải ngân, theo thời hạn xác nhận đang có. Khi đã chuyển chờ hoàn vốn, người vay có thể ký thao tác hủy hiện có để hoàn toàn bộ vốn ngay, còn người cho vay có thể tự yêu cầu hoàn khi hết thời hạn xác nhận của hợp đồng. Xác nhận hoàn vốn tiếp tục lấy từ ledger. Cập nhật chứng nhận và thu hồi quyền ký đã phát hành ngoài ứng dụng thuộc phần tích hợp hợp đồng. SQLite bổ sung trường lý do qua `011_funded_limit_recheck.sql`.

Theo câu 5, bản thử chống giữ lặp bằng một lượt giữ cho mỗi tài khoản trên mỗi yêu cầu vay trong suốt đợt đăng. Với phiên mẫu cũ, định danh mẫu thay cho tài khoản. Bấm hủy giữ chỗ sẽ mở lại yêu cầu cho người khác nếu thời hạn đăng 72 giờ còn hiệu lực. Khi đã chuẩn bị giao dịch khóa vốn Testnet, hệ thống chỉ nhả sau khi ledger xác nhận giao dịch đã hết hiệu lực mà vốn chưa khóa. Migration `012_reservation_attempts.sql` lưu các lượt giữ và bổ sung các lượt đang mở còn lưu trong cơ sở dữ liệu.

### Trả trước một phần

Theo câu 3, lần trả thêm phân bổ lần lượt vào lãi quá hạn, gốc quá hạn, lãi đến hạn và lãi phát sinh, gốc đến hạn, sau đó giảm gốc trước hạn. Kỳ ngoài lịch áp dụng Actual/365 với dư gốc, không tính kép. Phần lãi phát sinh chưa trả được chuyển tiếp vào kỳ kế tiếp và được tính một lần. Lãi suất và các ngày đến hạn giữ nguyên. Các kỳ còn lại dùng lịch dư nợ giảm dần, kỳ đầu sau ngày trả thêm dùng lãi Actual/365 cho phần thời gian còn lại của kỳ.

Hợp đồng Escrow Testnet hiện nhận từng kỳ đã cam kết. Phần trả trước chạy dưới dạng mô phỏng off-chain và tách biệt với lịch và trạng thái thanh toán Testnet. Mô phỏng lấy lịch và các kỳ đã ghi nhận tại lúc bắt đầu làm bản gốc. Khi lưu trả thêm, API lưu cả lịch gốc và từng phiên bản mới bằng `013_prepayment_simulation.sql`, kèm ngày, số tiền và phân bổ. Nhật ký dùng mã yêu cầu chống ghi lặp. Phần thực hiện trả trước bằng giao dịch Stellar đợi tích hợp hợp đồng tương thích.

### Cơ cấu nợ

Theo câu 6, người vay chọn dời ngày trả, kéo dài kỳ hạn hoặc điều chỉnh số tiền từng kỳ. Người vay, người đã cấp vốn và quản lý rủi ro xác nhận riêng trên cùng đề xuất. Xác nhận thứ ba lưu ngày áp dụng và phiên bản lịch mới trong cùng giao dịch SQLite. Việc trả nợ được đối soát trong lúc chờ có thể làm thay đổi nghĩa vụ còn lại, khi đó cần một đề xuất mới. Chứng từ quá hạn lịch gốc, lịch trước cơ cấu, lịch đề xuất và lịch sử quá hạn tại thời điểm áp dụng vẫn đọc lại được.

Bản thử giữ nguyên tổng gốc, tổng lãi còn lại trên lịch và lãi suất đã ký khi phân bổ nghĩa vụ. PDF chưa nêu công thức tính lãi hoặc phí phát sinh riêng do dời hoặc gia hạn. Sau khi áp dụng, số ngày quá hạn mô phỏng tính trên ngày đến hạn mới. Chứng từ ledger, điểm tín nhiệm dùng cho khoản vay thật trên Testnet và số dư ví tiếp tục dựa trên hợp đồng hiện hành. Migration `014_restructure_proposals.sql` chứa đề xuất, xác nhận và lịch sử của từng phiên bản.

### Xem chứng từ trong bản thử

Ca Xưởng in Mộc có năm bản xem trước dạng HTML. Nội dung giả lập dùng chung bộ số liệu thu chi với phần chấm điểm mặc định của ca. Khi người duyệt nhập số liệu đối chiếu riêng, phần kết quả dùng số liệu đã lưu và bản xem trước vẫn thể hiện chứng từ gốc mô phỏng. Điều hướng theo vai trò đưa người dùng vào đúng khu vực làm việc sau khi đăng nhập.

Người vay có thể đính kèm PDF, PNG hoặc JPEG thử nghiệm vào loại chứng từ tương ứng hoặc thêm chứng từ tự đặt tên. API kiểm tra quyền, trạng thái và phiên bản hồ sơ, rồi mã hóa tệp trước khi lưu cùng phiên bản chứng từ trong SQLite. Người duyệt tải bản đính kèm qua đường dẫn có kiểm tra quyền và sử dụng mục nhập số liệu đã đối chiếu khi xử lý dữ liệu của tệp.

Giao diện bản thử dùng xanh biển đậm và xanh ngọc nhạt. Màu trạng thái duyệt đi cùng nhãn văn bản. Xanh lá biểu thị đã xác minh, vàng cam biểu thị cần bổ sung, đỏ biểu thị không hợp lệ và xanh dương biểu thị chờ duyệt. Trang đăng nhập dùng hình mạng lưới ngang hàng do ImageGen tạo với các nút nối trực tiếp. Các trang nghiệp vụ dùng ảnh tiền minh họa, hồ sơ giấy, biểu đồ hoặc máy tính. Thông tin kỹ thuật mở từ chân khu vực làm việc.

### Phạm vi đối chiếu với báo cáo Fintech

- STELLAR (2).pdf trang 34 và 54 đặt xác thực tín nhiệm trước cấp vốn và cập nhật từ lịch sử trả nợ. Bản Testnet dùng registry phi chuyển nhượng theo ví, mã cam kết có khóa, hạng, giới hạn và thời hạn. Điểm chi tiết giữ ngoài chuỗi theo D02. Escrow v3 kiểm tra chứng thực ở cả hai bước khóa vốn và giải ngân.
- STELLAR (2).pdf trang 36 và 54 mô tả nguồn phí và cơ chế trích quỹ nhưng chưa định mức. Trang 46 đặt tích hợp Anchor sau Ideathon. Bản Testnet giữ một người cấp đủ vốn và chưa trích phí nghiệp vụ.
- TRẢ LỜI 6 CÂU HỎI .pdf trang 2 và 4 xác nhận mức quỹ tối đa 30% gốc chưa thu hồi, đồng thời đánh dấu cách phân bổ tiền thu hồi sau chi bù là đề xuất chưa được quy định trong MVP. Chi quỹ tiếp tục dùng ledger mô phỏng, không tự khấu trừ vào dòng tiền Escrow.

## Rủi ro quyết định phạm vi

Rủi ro chính gồm hóa đơn giả hoặc trùng, bất công với người có ít dữ liệu, tái nhận dạng qua ví và lịch sử giao dịch, mất khóa ví, Oracle bị chiếm quyền, trustline/issuer khóa tài sản, lỗi số học và phân kỳ dữ liệu sau RPC gián đoạn hoặc Testnet reset. Khả năng cung cấp dữ liệu của đối tác, Anchor và xử lý nợ hợp pháp chi phối khả năng triển khai thực. Xem [thiết kế bảo mật](SECURITY_DESIGN.md) và [tiêu chí kiểm thử](TESTING_PLAN.md).

## Tổng quan theo vai trò và xác nhận giao dịch

Trang Tổng quan tổng hợp dữ liệu từ các API của từng vai trò. Dùng hạn mức tham chiếu ba tháng khi đã có báo giá lưu để người dùng biết kỳ hạn của số liệu. Màn hình ví đọc Horizon Testnet theo cấu hình nhà phát hành. Hộp xem giao dịch dùng XDR đã chuẩn bị để hiển thị phí và địa chỉ nhận. Khi đóng hộp, thời hạn của XDR vẫn áp dụng, bao gồm thời gian chờ trước khi nhả lượt giữ chỗ.
