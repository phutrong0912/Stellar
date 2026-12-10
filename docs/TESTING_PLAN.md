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
