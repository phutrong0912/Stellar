# Thiết kế Soroban Smart Contract

Bản thiết kế hai smart contract viết bằng Rust (`soroban-sdk`) cho Stellar Testnet: `reputation` (SBT Registry) và `escrow` (Escrow ký quỹ khoản vay), phụ thuộc D01–D07 và D11 trong [phân tích](PROJECT_ANALYSIS.md). Dữ liệu nhạy cảm (CCCD, hóa đơn gốc, mục đích vay chi tiết) nằm hoàn toàn ngoài chuỗi.

> **Lưu ý cho thành viên Web/API trên Windows:** Bạn không bắt buộc phải cài Rust hay Stellar CLI để code và chạy Web/API hàng ngày. Khi contract đã được build và deploy lên Stellar Testnet, chỉ cần điền `REPUTATION_CONTRACT_ID` và `ESCROW_CONTRACT_ID` vào tệp `.env` là Web và API giao tiếp trực tiếp được với Testnet. GitHub Actions CI sẽ tự động kiểm tra và build `.wasm` cho phần contract.

## 1. SBT Registry (`contracts/reputation`)

| Hàm | Quyền và điều kiện |
| --- | --- |
| `version()` | Trả về phiên bản giao diện contract (khởi tạo từ P01 để kiểm tra build và deploy). |
| `publish(wallet, attestation)` | Chỉ Oracle (`require_auth`). Kiểm tra `policy_version`, `commitment` 32 byte, version tăng dần, `expires_at` ở tương lai, miền `band` và `max_principal`. Ghi phiên bản bất biến và cập nhật con trỏ hiện hành. |
| `revoke(wallet, expected_version)` | Chỉ Oracle (`require_auth`). Thu hồi phiên bản hiện hành bằng cách ghi bản ghi thu hồi mới, vẫn giữ lịch sử cũ. |
| `get_current(wallet)`, `get_version(wallet, version)` | Đọc công khai, trả trạng thái rõ nếu chưa có chứng thực. Escrow chỉ chấp nhận bản hiện hành đang `ACTIVE`, đúng policy và chưa hết hạn. |
| `rotate_oracle(new_address)` | Quản trị hiện tại và địa chỉ mới cùng `require_auth`. Không cấp quyền can thiệp quỹ Escrow. |

## 2. Soroban Escrow (`contracts/escrow`)

| Hàm | Quyền, điều kiện và hậu quả |
| --- | --- |
| `version()` | Trả về phiên bản giao diện contract (khởi tạo từ P01). |
| `open(loan_id, borrower, terms)` | `borrower.require_auth()`. Kiểm tra `loan_id` chưa tồn tại, tối đa 1 khoản đang mở theo ví, `eligibility` từ SBT Registry cho phép `principal` và `term_days`, lưu trạng thái `OPEN`. |
| `cancel(loan_id, terms_hash)` | `borrower.require_auth()`, đang `OPEN` -> chuyển `CANCELLED`. |
| `fund(loan_id, lender, terms_hash)` | `lender.require_auth()`, `lender != borrower`, đang `OPEN` và trước hạn -> khóa đủ `principal` từ ví lender qua SAC, chuyển `FUNDED`. |
| `accept(loan_id, terms_hash)` | `borrower.require_auth()`, đang `FUNDED` và trước hạn nhận -> kiểm tra lại eligibility, chuyển `principal` qua SAC cho borrower, chuyển `ACTIVE`. |
| `expire(loan_id)` | Bất kỳ ai gọi khi đang `OPEN` và quá hạn cấp vốn -> `EXPIRED`. |
| `refund(loan_id)` | Bất kỳ ai gọi khi đang `FUNDED` và quá hạn nhận -> hoàn đủ `principal` qua SAC về đúng `lender` đã ghim, chuyển `REFUNDED`. |
| `repay(loan_id, payment_id, amount, terms_hash)` | `borrower.require_auth()`, đang `ACTIVE/LATE/DEFAULTED`, `payment_id` chưa dùng, `0 < amount <= remaining_due`. Chuyển qua SAC cho `lender`, phân bổ gốc trước lãi theo kỳ cũ nhất; dư nợ bằng 0 thì sang `SETTLED`. |
| `mark_due(loan_id)` | Bất kỳ ai gọi khi kỳ cũ nhất thiếu tiền và `now >= due_at` (`LATE`) hoặc `now >= due_at + grace_seconds` (`DEFAULTED`). |

```mermaid
stateDiagram-v2
  [*] --> OPEN: open
  OPEN --> CANCELLED: borrower hủy
  OPEN --> EXPIRED: hết hạn cấp vốn
  OPEN --> FUNDED: lender cấp đủ vốn
  FUNDED --> ACTIVE: borrower ký nhận đúng hạn
  FUNDED --> REFUNDED: quá hạn nhận và hoàn vốn
  ACTIVE --> LATE: quá hạn kỳ trả
  ACTIVE --> DEFAULTED: quá grace period
  LATE --> ACTIVE: trả đủ kỳ quá hạn
  LATE --> DEFAULTED: quá grace period
  ACTIVE --> SETTLED: dư nợ bằng 0
  LATE --> SETTLED: dư nợ bằng 0
  DEFAULTED --> SETTLED: dư nợ bằng 0
```

## Công thức lãi đơn và kiểm tra số học

- Dùng số nguyên `i128` theo đơn vị nhỏ nhất của tài sản và `checked_*` để chống tràn số.
- Lãi tổng cố định: `floor(principal * rate_bps * term_days / (10_000 * 365))`, phân bổ theo tỷ trọng phần gốc từng kỳ và dồn phần dư làm tròn vào kỳ cuối (đồng bộ 1-1 với hàm tính toán trong `packages/shared` để nhóm Fintech đối chiếu dễ dàng).
- Chuyển token SAC và cập nhật trạng thái xảy ra trong cùng giao dịch (atomic); nếu chuyển token lỗi, toàn bộ giao dịch rollback.

## Phạm vi hợp đồng đang triển khai trên Testnet

Registry `p2p-reputation-v1` lưu chứng thực theo ví, phiên bản và thời hạn. Oracle đăng bản mới hoặc thu hồi bằng cách tạo phiên bản kế tiếp. Registry công khai hạng, giới hạn, thời hạn và mã cam kết HMAC. Điểm chi tiết, chứng từ và dữ liệu nhận dạng ở ngoài chuỗi theo D02. Escrow `p2p-escrow-v3` đọc registry khi khóa vốn và khi người vay ký nhận. API kiểm tra thêm hạn mức theo kỳ hạn cụ thể trước khi cấp quyền ký. Khoản vay đang chạy trên v2 tiếp tục dùng hợp đồng cũ.

Hợp đồng hiện nhận một khoản cấp đủ vốn. Sau khi giữ chỗ ngoài chuỗi, API cấp chứng thực `fund` loại Ed25519 có hạn ngắn, ràng buộc vào hợp đồng, mã khoản vay, hai ví, số tiền TVND và mã băm điều khoản. Ví người cho vay ký giao dịch `fund`. Bản ghi được ghi vào storage bền vững và hệ thống đối soát từ Testnet.

Khi người vay chọn nhận vốn, API kiểm tra lại hồ sơ mẫu và cấp chứng thực riêng cho `accept`. Hợp đồng yêu cầu chữ ký của người vay, kiểm tra thời hạn 24 giờ và chuyển đủ vốn sang ví đã ghim. Người vay có thể ký hủy trước giải ngân để hoàn vốn vào đúng ví lender. Sau thời hạn, bất kỳ ai có thể gọi `refund` trực tiếp trên hợp đồng, tài sản luôn về đúng ví đã cấp.

Phiên bản `p2p-escrow-v2` ghim danh sách gốc và lãi của từng kỳ vào chữ ký cấp vốn. Tổng gốc các kỳ phải bằng gốc của khoản vay. Mỗi lệnh `repay(loan_id, installment)` đòi hỏi chữ ký của ví người vay và đúng số thứ tự kỳ tiếp theo. SAC chuyển nguyên số tiền của kỳ từ người vay tới người cho vay trong cùng giao dịch ghi nhận kỳ đã trả. Giao dịch kỳ cuối chuyển khoản vay sang `Settled`. Bản demo dùng lịch trả góp dư nợ giảm dần đã chốt của ca mẫu. Hạn trả hiển thị theo ngày giải ngân và quy ước tháng của lịch Việt Nam. Cho phép trả liên tiếp trên Testnet để thử, giữ nguyên số tiền từng kỳ. Phí chậm trả và cập nhật SBT nằm ngoài bước này.
