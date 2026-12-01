# Kế hoạch kiểm thử

Môi trường unit và integration chạy cục bộ với PostgreSQL và Soroban test environment. E2E dùng Stellar Testnet và ví/tài sản thử. Dùng fixture phi cá nhân, đánh dấu attestation thử nghiệm tách biệt. Điểm từ chứng từ thật chỉ có sau khi nguồn và policy được duyệt. Các ca sau là tiêu chí dự kiến.

| ID và truy vết | Cấp | Kịch bản và kỳ vọng |
| --- | --- | --- |
| T01 F01/N01 | API và E2E | Challenge sai domain/network, nonce hết hạn/thử lại đồng thời, signer sai, role sai, CSRF. Không tạo phiên ngoài luồng hợp lệ. Điều tra revoke, đổi ví và phân quyền theo tài nguyên. |
| T02 F01–F02/N01 | Integration | File sai MIME, quá lớn, nội dung scan lỗi, URL hết hạn, chủ thể khác tải, scan pending, reviewer tự duyệt. Không lộ PII hoặc ghi lên chuỗi. |
| T03 F02 | Unit và integration | Chứng từ trùng, giả, không chính chủ, thiếu dữ liệu ba tháng hoặc nguồn từ chối, consent hết/rút, dữ liệu mới cùng obligation. Không tạo điểm mặc định. Tái tính cùng snapshot/policy cho cùng kết quả và mã lý do. |
| T04 F02/N01 | Contract | Attestation sai quyền/expiry/policy, publish lại version, thay commitment, revoke và rotate; kiểm cross-contract eligibility và tính phi chuyển nhượng. |
| T05 F03–F04 | Contract và E2E | Hai lender tranh khoản, thay terms, tự cấp vốn, asset sai, không đủ số dư, expiry trước/đúng/sau mốc, thiếu vốn, borrower không nhận. Chỉ một lần fund, accept hoặc refund hợp lệ. |
| T06 F04–F05 | Contract và E2E | Trustline đã bỏ, issuer reject, repay/fund/disburse/refund lỗi giữa các chuyển token. Trạng thái và tiền rollback; retry đúng khi điều kiện phục hồi. |
| T07 F05 | Unit, property và E2E | Trả lẻ, trả trước, nhiều kỳ, lãi làm tròn tới đơn vị nhỏ nhất, số âm/0/thừa, i128 gần giới hạn, trả cùng payment ID, đúng mốc due/grace, cure và trả sau default. Gốc/lãi khớp sổ, số dư không âm, không mất dấu mốc trễ. |
| T08 F03–F05/N03 | Integration | Retry payload trùng/khác, đồng thời submit, RPC timeout sau submit, sequence cạnh tranh, ký lại hết hạn, event bị lặp hoặc đến chậm, restart khi đang commit. Tối đa một tác động cho mỗi lệnh hợp lệ. |
| T09 N03–N04 | Testnet và vận hành | TTL, archive/restore, cửa sổ RPC bị hụt, upload snapshot projection, reset, backup/restore DB. Phát hiện khoảng thiếu và đối soát trước khi công bố hoặc chấm điểm tiếp. |
| T10 N01/N04 | Kiểm thử bảo mật phòng thủ | Audit quyền, cấu hình, dependency và mã nguồn, secret scanning, kiểm rò PII ở XDR/event/log/error, diễn tập signer bị thu hồi. Lưu mức độ, biện pháp và bằng chứng retest. |
| T11 N02/N05 | Testnet và UI | Đo p50/p95 thời gian prepare, ký, xác nhận và ingest; phí XLM và tài nguyên. Kiểm trạng thái RPC chậm, ví từ chối ký, accessibility bàn phím, mobile, điều khoản đọc trước ký. |
| T12 F06 | Đánh giá tích hợp | Nếu Anchor sandbox được duyệt, test pending/error/refund, callback trùng/sai xác thực, đối soát với ID sổ cái. Pool/quỹ có kế hoạch riêng khi quy tắc được duyệt. |

Phân tách kiểm thử quyền contract với mock auth và ca dùng chữ ký thật. So sánh sổ cái trước/sau cho các bất biến tiền. Dùng matrices thời điểm cố định và golden vectors cho schedule/rounding/commitment. CI chạy unit, integration và build Wasm. Testnet smoke và E2E theo môi trường deploy, ghi network, contract IDs, commit, tx hash thử, pass/fail và các ca chưa chạy. Phê duyệt các SLO, giới hạn tải, RPO/RTO và ngưỡng budget trước nghiệm thu P09. Cập nhật [TASKS.md](../TASKS.md) khi có bằng chứng.
