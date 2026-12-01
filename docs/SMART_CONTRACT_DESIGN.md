# Thiết kế Soroban Smart Contract

Bản thiết kế giao diện dự kiến, phụ thuộc D01–D07 và D11 trong [phân tích](PROJECT_ANALYSIS.md). Hai contract Rust/Wasm, dùng `Address`, `BytesN<32>`, `u32/u64` và số lượng `i128` trong miền dương đã giới hạn. Loan ID ngẫu nhiên toàn cục và operation ID do client tạo, khóa theo loan. `__constructor` thiết lập một lần, kiểm tra cấu hình, ghim registry và SAC theo deployment. MVP đề xuất contract Escrow cố định mã theo deployment, không có chức năng rút quỹ hoặc đổi điều khoản do admin. Dữ liệu gốc và chi tiết định danh nằm ngoài chain.

## SBT Registry

| Hàm | Quyền và điều kiện |
| --- | --- |
| `publish(wallet, attestation)` | Oracle với `require_auth` theo invocation. Kiểm tra schema/policy hợp lệ, commitment 32 byte, version tiếp theo, expiry tương lai, miền band/hạn mức và identity ví. Ghi phiên bản bất biến và cập nhật con trỏ. |
| `revoke(wallet, expected_version)` | Oracle với `require_auth`. Phiên bản đích là hiện hành và còn hiệu lực thu hồi. Ghi phiên bản thu hồi mới, giữ lịch sử. |
| `get_current(wallet)`, `get_version(wallet, version)` | Đọc công khai, trả trạng thái rõ nếu thiếu. Eligibility yêu cầu bản hiện hành active, đúng policy, chưa hết hạn. |
| `rotate_oracle(new_address)` | Địa chỉ quản trị đa chữ ký require_auth, địa chỉ mới require_auth để chứng minh kiểm soát. Không cấp quyền Escrow. Phát event thay đổi. |

Attestation chứa `schema_version, policy_version, version, commitment, band, max_principal, expires_at, status`. Dùng canonical serialization có phiên bản và commitment băm với salt ngẫu nhiên giữ riêng, domain tách theo network, registry, ví và policy. Hash chứng cứ và hash giao dịch là hai giá trị khác nhau. Registry không có API chuyển chủ sở hữu. Events `AttestationPublished, AttestationRevoked, OracleRotated` dùng schema version và loại bỏ lý do cá nhân. Escrow đọc Registry trực tiếp để kiểm tra eligibility.

## Escrow

| Hàm | Quyền, điều kiện và hậu quả |
| --- | --- |
| `open(loan_id, borrower, terms)` | Borrower require_auth. Loan ID mới, một khoản chưa kết thúc theo ví, eligibility hiện hành cho phép số tiền và thời hạn theo policy, lịch và thời hạn theo giới hạn contract. Ghi `OPEN`. |
| `cancel(loan_id, terms_hash)` | Borrower require_auth, `OPEN` và chưa quá hạn cấp vốn. Sang `CANCELLED`. |
| `fund(loan_id, lender, terms_hash)` | Ví lender require_auth. `OPEN`, trước hạn, ví khác borrower, khóa đủ principal từ lender qua SAC. Ghim lender và hạn nhận, sang `FUNDED`. |
| `accept(loan_id, terms_hash)` | Borrower require_auth. `FUNDED`, trước hạn nhận, kiểm tra lại eligibility theo policy đã ghim và trustline/balance limit qua SAC. Chuyển principal cho borrower, chốt thời điểm bắt đầu, sang `ACTIVE`. |
| `expire(loan_id)` | Bất kỳ caller chịu phí. `OPEN` và đã đến hạn cấp vốn. Sang `EXPIRED`. |
| `refund(loan_id)` | Bất kỳ caller chịu phí. `FUNDED` và đã đến hạn nhận. Chỉ tới lender đã ghim, đúng principal. Nếu SAC từ chối, giữ `FUNDED` để thử lại sau khi xử lý trustline/issuer. Thành công sang `REFUNDED`. |
| `repay(loan_id, payment_id, amount, terms_hash)` | Borrower require_auth. `ACTIVE/LATE/DEFAULTED`, payment ID chưa dùng và amount trong khoảng còn nợ. Cập nhật quá hạn theo timestamp trước khi phân bổ, chuyển atomically qua SAC từ borrower qua Escrow đến lender, ghi phân bổ và event. Đủ tiền sang `SETTLED`. |
| `mark_due(loan_id)` | Bất kỳ caller chịu phí. Kiểm tra ledger timestamp, khoản thiếu của kỳ cũ nhất, grace period đã ký. Chỉ chuyển khi có thay đổi trạng thái hợp lệ. |
| `get_loan(loan_id)`, `get_installment(loan_id, ordinal)` | Đọc công khai với định danh và chỉ số hợp lệ, không lộ dữ liệu ngoài chuỗi. |

```mermaid
stateDiagram-v2
  [*] --> OPEN: open
  OPEN --> CANCELLED: borrower hủy
  OPEN --> EXPIRED: hết hạn cấp vốn
  OPEN --> FUNDED: lender cấp đủ vốn
  FUNDED --> ACTIVE: borrower ký nhận đúng hạn
  FUNDED --> REFUNDED: quá hạn nhận và đã hoàn vốn
  ACTIVE --> LATE: kỳ thiếu tiền đã đến hạn
  ACTIVE --> DEFAULTED: quá grace period
  LATE --> ACTIVE: trả đủ các kỳ quá hạn
  LATE --> DEFAULTED: quá grace period
  ACTIVE --> SETTLED: dư nợ bằng 0
  LATE --> SETTLED: dư nợ bằng 0
  DEFAULTED --> SETTLED: dư nợ bằng 0
```

## Điều khoản, số học và bất biến

- Điều khoản ký gồm borrower, asset, principal, rate bps, term_days, policy version, thời hạn cấp vốn, cửa sổ nhận, danh sách hữu hạn kỳ với offset, phần gốc từng kỳ và grace period. Hash canonical gồm deployment/contract và loan ID. Validate offsets tăng và offset cuối bằng term_days × 86.400 giây, tổng gốc bằng principal, số kỳ dương và dưới giới hạn tài nguyên. Mốc kỳ trả tính từ ledger timestamp lúc nhận. Chốt chính sách so sánh tại mốc, đề xuất nhận/cấp vốn khi `now < deadline`, được đánh dấu khi `now >= dueAt`, vỡ nợ khi `now >= dueAt + grace`.
- Phương án cần duyệt D04/D11 là lãi đơn cố định theo principal, `floor(principal × rate_bps × term_days / (10_000 × 365))`. Phân bổ lãi theo tỷ trọng phần gốc từng kỳ, phần dư làm tròn đưa vào kỳ cuối. Contract tính lại hoặc kiểm lịch khớp công thức, dùng checked arithmetic với cap đầu vào bảo vệ phép nhân. Thời gian và số tiền khác ngoài miền bị từ chối.
- Trả vào kỳ cũ nhất, gốc rồi lãi trong kỳ, cho phép trả nhiều kỳ trước hạn theo tổng đã chốt. Khi trả sau hạn, giữ lịch sử mốc vi phạm dù khoản quay về ACTIVE hoặc SETTLED. Từ chối trả 0, số âm và số vượt tổng còn nợ, không charge phí nghiệp vụ. Nếu token transfer thất bại thì rollback toàn bộ payment. Escrow không tự trích ví.
- Trạng thái và chuyển token thay đổi trong cùng giao dịch. Ghi nợ mỗi khoản tách khỏi số dư SAC tổng hợp. Khoản chuyển trực tiếp vào địa chỉ Escrow không tạo funding hoặc repayment. Mỗi khoản giải ngân hoặc refund tối đa một lần và không đồng thời. Tổng nhận đã phân bổ bằng tổng gốc/lãi trả, số dư nghĩa vụ không âm. Khóa khoản đang mở được giải phóng khi terminal. Lỗi chuẩn gồm `Unauthorized, InvalidState, InvalidTerms, Expired, Ineligible, DuplicatePayment, InvalidAmount, ArithmeticError, AssetTransferFailed`.
- Events có schema version, loan ID và dữ liệu kế toán tối thiểu gồm `LoanOpened, LoanFunded, LoanDisbursed, LoanCancelled, LoanExpired, LoanRefunded, LoanRepaid, LoanLate, LoanDefaulted, LoanCured, LoanSettled`. Ghi instance config và persistent records cho các bất biến tài sản, bao gồm marker chống replay. Duy trì TTL và thử restore code/state/record trước khi chạy lại giao dịch. Worker có thể gọi thao tác theo thời gian; contract tự kiểm tra điều kiện trong từng lần invoke.

Tham chiếu triển khai. [Soroban cross-contract](https://developers.stellar.org/docs/learn/fundamentals/contract-development/contract-interactions/cross-contract) · [Soroban persistent storage](https://developers.stellar.org/docs/build/guides/storage/use-persistent).
