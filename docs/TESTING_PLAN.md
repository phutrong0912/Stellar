# Kế hoạch kiểm thử

Kiểm thử đơn vị (unit) và tích hợp chạy trực tiếp trên máy cá nhân bằng `npm test` (với SQLite tạm/test) và `cargo test` (với Soroban test environment), **không cần Docker**. Kiểm thử E2E thực hiện trên Stellar Testnet với ví Freighter và dữ liệu thử nghiệm phi cá nhân.

| ID và truy vết | Cấp | Kịch bản và kỳ vọng |
| --- | --- | --- |
| T01 F01/N01 | API và E2E | Challenge sai mạng/hết hạn, dùng lại nonce, sai chữ ký, sai vai trò. Không tạo phiên ngoài luồng hợp lệ. |
| T02 F01–F02/N01 | Integration | File chứng từ sai định dạng, vượt dung lượng cho phép, chủ thể khác truy cập, reviewer tự duyệt hồ sơ mình. Không lộ PII và không ghi file lên chuỗi. |
| T03 F02 | Unit và Integration | Công thức chấm điểm trong `packages/shared`: chứng từ trùng `obligation_fingerprint`, thiếu dữ liệu 3 tháng, rút consent. Không tạo điểm mặc định; chạy lại cùng snapshot và policy cho cùng kết quả. |
| T04 F02/N01 | Contract | `reputation`: sai quyền Oracle, expiry quá khứ, publish phiên bản mới, revoke, rotate Oracle, tính phi chuyển nhượng. |
| T05 F03–F04 | Contract và E2E | `escrow`: hai lender tranh cấp vốn, tự cấp vốn, thiếu số dư, quá hạn cấp vốn/quá hạn nhận -> chỉ một lần fund, accept hoặc refund hợp lệ. |
| T06 F04–F05 | Contract và E2E | Trustline thiếu/bị bỏ, lỗi chuyển SAC -> rollback toàn bộ trạng thái và số dư. |
| T07 F05 | Unit và Contract | Công thức tính lãi đơn và phân bổ kỳ trả trong `packages/shared` khớp 100% với Soroban Escrow: trả lẻ, trả trước, nhiều kỳ, số âm/0/thừa, trùng `payment_id`, mốc `LATE`/`DEFAULTED`/`SETTLED`. |
| T08 F03–F05/N03 | Integration | Gửi trùng `Idempotency-Key` cùng/khác payload, RPC timeout, quét lặp sự kiện ledger -> tối đa một tác động cho mỗi lệnh hợp lệ. |
| T09 N03–N04 | Testnet và vận hành | Xử lý mất kết nối RPC, khôi phục đối soát từ checkpoint và sao lưu file `dev.db`. |
| T10 N01/N04 | Bảo mật cơ bản | Kiểm tra không rò bí mật vào Git/log, từ chối mạng `PUBLIC` ở cấu hình demo, kiểm tra phân quyền API. |
| T11 N02/N05 | Testnet và UI | Kiểm tra giao diện tiếng Việt trên desktop/mobile, tóm tắt điều khoản trước khi ký Freighter, thông báo rõ khi ví từ chối ký hoặc RPC chậm. |
| T12 F06 | Nghiên cứu mở rộng | Đánh giá tích hợp Anchor sandbox (SEP-10/SEP-24) sau khi hoàn thành luồng Testnet cốt lõi. |

Kiểm thử lệnh Prisma dùng đường dẫn schema có dấu cách và ký tự &. Trên Windows, ca kiểm thử đặt thư mục tạm không tồn tại để xác nhận lệnh tự chuyển sang thư mục tạm cục bộ và vẫn tạo đúng SQLite.

Kiểm thử tích hợp hồ sơ mẫu dùng một cơ sở SQLite tạm. Kịch bản đi qua tạo và tải lại hồ sơ, hạn chế quyền, gửi duyệt, yêu cầu bổ sung, thay chứng từ, gửi lại, xác minh và từ chối. Kiểm tra phiên bản cũ bị từ chối, hai lệnh thêm chứng từ đồng thời chỉ ghi một lần, lịch sử đầy đủ và dữ liệu còn khi mở lại SQLite.

Kiểm thử công thức mô phỏng tVND tại `packages/shared/test/testLoanQuote.test.ts`. Đối chiếu ca Fintech vay 3 triệu trong 3 tháng với ba kỳ trả 1.020.066, 1.020.066 và 1.020.067 tVND. Kiểm tra mức trả tối đa của hộ kinh doanh và freelancer, trần và kỳ hạn theo hạng, thiếu dữ liệu, dòng tiền âm, hạn mức dưới mức vay tối thiểu, ngày cuối tháng và số dư kỳ cuối.

Bổ sung ca PDF cho cửa sổ 3–6 tháng đã kết thúc, chi phí thận trọng, nợ cao nhất trong kỳ hạn và hạn mức 8.234.000 tVND. Đối chiếu điểm 99, 90, 98 và điểm freelancer 88. Khi dữ liệu lịch sử hoặc tỷ lệ xác minh nguồn thu chưa đủ, kiểm thử điểm tổng và hạng đều để trống.

Kiểm thử đăng/giữ chỗ bằng SQLite và đồng hồ điều khiển. Kiểm tra yêu cầu chưa xác minh, hồ sơ chưa có tỷ lệ nguồn thu, hạn mức, xác nhận điều khoản, bản nháp không xuất hiện công khai, hai phiên cùng định danh đăng trùng, hai người giữ chỗ đồng thời, gửi lại không kéo dài thời hạn, hết 30 phút mở lại, giữ chỗ sát mốc 72 giờ, hết hạn và hủy giải phóng yêu cầu.

Kiểm thử khóa/hoàn vốn mẫu dùng đồng hồ điều khiển và SQLite. Kiểm tra giới hạn giữ chỗ, sai người hoặc sai số tiền, thiếu số dư, lặp yêu cầu, hạn 24 giờ từ lúc khóa độc lập với hạn 72 giờ, hủy khi đã khóa, duy nhất một lần hoàn về đúng định danh và giới hạn khoản mở được giải phóng sau hoàn.

Cập nhật bằng chứng kiểm thử vào [TASKS.md](../TASKS.md) và [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) sau mỗi pha.

Kiểm thử tài khoản mô phỏng trên SQLite với [accounts.test.ts](../apps/api/test/accounts.test.ts). Bao gồm đăng ký hai vai công khai, từ chối tự cấp vai người duyệt, đăng nhập bằng tài khoản được cấp, phiên hết hạn và đăng xuất, chặn thao tác sai vai và phục hồi đúng hồ sơ sau khi đăng nhập lại. Ca đầu cuối đi từ nộp hồ sơ tới hoàn toàn bộ vốn mẫu.

Kiểm tra lịch sử hoàn trả bằng tài khoản người vay Xưởng in Mộc trên bản build. Mở màn hình yêu cầu vay sau tất toán, mở chi tiết và đối chiếu tiền gốc, ngày tất toán, thời điểm trả và biên nhận của cả ba kỳ. Xác nhận biểu mẫu tạo yêu cầu mới xuất hiện cạnh lịch sử và API dùng danh sách khoản vay riêng của phiên đăng nhập.

Kiểm thử tích hợp đánh giá lại điểm bằng dữ liệu đối soát trên SQLite. Đồng hồ chuyển từ 23:59:59 ngày đến hạn sang 00:00:00 ngày kế tiếp theo giờ Việt Nam. Kiểm tra điểm và việc chặn báo giá ở ngày 1, ngưỡng điểm của ngày 30 và 31, sau khi trả bù trong lúc vẫn còn kỳ tiếp theo và sau tất toán. Kiểm tra phân loại 2/3 kỳ đúng hạn, điểm hạng A được dùng trong báo giá kế tiếp và hạn mức giữ nguyên khi hạng và dòng tiền giống trước.

Kiểm thử hàng chờ thẩm định bằng đồng hồ điều khiển và dữ liệu đối soát mẫu. Kiểm tra phân quyền, dư gốc và lãi theo lịch, mốc 90/91 ngày và trường hợp trả bù một kỳ khiến kỳ còn quá hạn lâu nhất giảm xuống dưới ngưỡng. Kiểm tra trạng thái rủi ro được bỏ khi rời hàng chờ và khoản vay tiếp tục ở luồng trả nợ.

Kiểm thử xác nhận vỡ nợ với cơ sở dữ liệu SQLite và đối soát thay thế trong bài kiểm thử. Bao gồm cấp vai quản lý rủi ro, từ chối tự đăng ký quyền, phân vai thẩm định/xác nhận, bắt buộc kết quả thẩm định hiện hành, chặn xác nhận khi trả bù hoặc giao dịch đang chờ, ghi quyết định duy nhất và kiểm tra trạng thái trả nợ đã giải ngân tiếp tục độc lập.

Kiểm thử quỹ trên SQLite với đồng hồ điều khiển và đối soát mẫu. Kiểm tra xác nhận vỡ nợ là điều kiện duyệt, quyền quản lý rủi ro, duyệt giữ nguyên số dư, chặn chi trước giờ chốt, hai yêu cầu chi cùng đợt chỉ thành công một lần và lịch sử khớp số dư sau chi. Kiểm tra số chi ở ví dụ thiếu quỹ 1.000.000 tVND và điều kiện ưu tiên mã khi phần thập phân bằng nhau.

Kiểm thử tỷ lệ xác minh theo tháng bằng 4 tháng có mức khai báo khác nhau. Kiểm tra ca dưới 80% chưa được duyệt, tổng 45/50 triệu là 90% và phần khai báo/xác minh còn khi tải lại hồ sơ. Kiểm tra báo giá 3 và 6 tháng được lưu tách, tính lại 3 tháng chỉ đổi dòng đó và vai người cho vay không nhận danh sách hạn mức riêng.

Kiểm thử hạn mức sau khóa vốn với SQLite và ledger mô phỏng. Cho phép chuẩn bị giao dịch khi hạn mức còn đủ. Giảm dòng tiền trước khi gửi giao dịch đã ký và kiểm tra giao dịch bị chặn, yêu cầu khác bị chặn ngay ở bước chuẩn bị, và tải lại yêu cầu còn lại chuyển `REFUND_PENDING`. Kiểm tra lãi suất và thời hạn đã ký, hủy để hoàn vốn từ phía người vay, và thao tác hoàn của người cho vay sau khi hết thời hạn xác nhận.

Kiểm thử hủy giữ chỗ bằng SQLite và ledger mô phỏng. Kiểm tra quyền của người đang giữ, giữ lại sau hủy hoặc hết hạn, người khác tiếp quản, hạn đăng giữ nguyên và chặn hủy sau khi đã khóa vốn. Với Testnet, kiểm tra chặn hủy trong thời gian giao dịch khóa vốn còn hiệu lực, cho hủy khi ledger đã qua mốc hết hiệu lực và từ chối gửi giao dịch đã nhả.

Kiểm thử mô phỏng trả trước một phần với ví dụ Fintech và ca có lãi/gốc quá hạn. Kiểm tra quá hạn được trả trước nghĩa vụ đến hạn, dư nợ và ngày đến hạn được kiểm soát, khoản trả ngoài kỳ không cộng lặp lãi khi có hai lần trả cùng ngày. Kiểm thử API từ chối vai sai, giữ lịch gốc, ghi mỗi lần trả thêm theo một phiên bản, lặp mã yêu cầu không tạo thêm bản ghi và lịch Escrow không đổi.

Kiểm thử cơ cấu nợ mô phỏng bằng SQLite và đồng hồ điều khiển. Kiểm tra tổng gốc và lãi bằng nghĩa vụ còn lại, chặn người cho vay ngoài khoản, chống gửi lặp, không áp dụng sau hai xác nhận, áp dụng đúng sau xác nhận thứ ba và giữ lịch sử quá hạn. Kiểm tra khoản trả nợ mới làm đề xuất đang chờ hết hiệu lực.

- T11 kiểm tra trang Tổng quan là trang mặc định sau đăng nhập, có số liệu và liên kết phù hợp với bốn vai trò. Trên desktop và màn hình hẹp, kiểm tra dữ liệu trống, tải lại và lỗi API. Trong Testnet, kiểm tra ví thiếu XLM, thiếu trustline chính xác và hộp xem giao dịch trước khi ký. Đóng hộp xem không gọi gửi giao dịch. Đối chiếu địa chỉ nhận và phí `feeStroops` từ API, sau đó kiểm tra trạng thái riêng của khoản và biên nhận sau đối soát.

Ca tạo SQLite mới của Prisma chạy qua cùng script với `npm run setup`. Ca này xác nhận script tạo được tệp và Prisma đọc được bảng sau khi đồng bộ schema. Trên Windows, ca kiểm thử đồng thời kiểm tra cơ chế dự phòng thư mục tạm.

- T11 kiểm tra khi quay lại tab sau lúc đổi trạng thái hồ sơ hoặc giữ chỗ từ tài khoản khác. Kiểm tra chỉ tải một lần khi focus và visibility đổi gần nhau, giữ dữ liệu nhập, không đọc khi tab ẩn, tự kiểm tra giao dịch đang chờ và ngừng sau khi xác nhận.
