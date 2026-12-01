# Thiết kế cơ sở dữ liệu

PostgreSQL quản lý dữ liệu off-chain và projection. Tài liệu mô tả schema logic đề xuất, gồm PK mặc định `id uuid` trừ khi nêu khác. FK, thời gian UTC theo `timestamptz`, mã enum và điều kiện CHECK phải có trong migration. Dùng `numeric(39,0)` kèm kiểm tra miền i128 và giới hạn sản phẩm, chỉ truyền tiền dưới dạng chuỗi đơn vị nguyên. Lãi suất trường `rate_bps` là số nguyên. Ledger timestamp và ledger sequence lưu riêng. Không dùng float cho tiền và lãi.

| Bảng | Trường chính và ràng buộc |
| --- | --- |
| `users`, `user_roles` | `users(status, created_at)`. `user_roles(user_id, role)` khóa ghép, FK tới users. |
| `wallets`, `wallet_challenges`, `sessions` | `wallets(user_id, network, address, verified_at, revoked_at)`, UNIQUE network/address và tối đa một ví hoạt động mỗi user/network theo đề xuất. Challenge có `nonce_digest, address, network, origin, expires_at, consumed_at`. Phiên có `user_id, wallet_id, token_digest, expires_at, revoked_at`. Consume challenge và tạo phiên atomically. |
| `kyc_cases`, `consents`, `documents` | Case có subject, reviewer, trạng thái, mã lý do và hồ sơ mã hóa. Consent có phạm vi nguồn/mục đích, version, thời điểm cấp/rút. Document có owner, case tùy loại, key riêng, trạng thái scan, loại, retention. |
| `payment_evidence` | `user_id, document_id, consent_id, source_type, obligation_fingerprint, due_at, paid_at, amount, currency, verification_status, reviewer_id`. Chỉ dùng hàng VERIFIED còn hiệu lực. Unique fingerprint nghiệp vụ trong tập đã xác minh, fingerprint tính có khóa để chống dò từ điển. |
| `scoring_policies`, `score_assessments`, `assessment_evidence` | Policy có version duy nhất, cấu hình và thời điểm duyệt. Assessment có `user_id, wallet_id, policy_id, outcome, score, max_amount, reason_codes, evidence_cutoff, commitment`. Score/limit nullable khi chưa đủ điều kiện. Bảng nối dùng khóa ghép assessment/evidence. |
| `deployments`, `attestations` | Deployment có network, generation, hai contract ID, asset code/issuer/SAC, WASM hash và mốc bắt đầu. Attestation có assessment, deployment, wallet, version, expiry, trạng thái và event xác nhận. Unique deployment/wallet/version. |
| `loan_drafts` | Chủ thể, tham số dự thảo, mục đích mã hóa, bản điều khoản bất biến sau khi prepare, terms hash, wallet, random loan ID và deployment. Bản sửa tạo revision mới. |
| `loans`, `installments` | Loan projection có deployment, loan ID trên chuỗi, borrower/lender address, asset, principal, rate, terms hash, trạng thái, thời hạn và ledger/version cuối. UNIQUE deployment/loan ID. Kỳ trả có loan FK, ordinal, due_at, principal_due, interest_due và số đã phân bổ. UNIQUE loan/ordinal. |
| `repayments` | Loan FK, event FK UNIQUE, operation ID, tiền nhận, phân bổ gốc/lãi và thời gian ledger. UNIQUE loan/operation ID. Tổng khoản trả bằng tổng phân bổ. |
| `tx_intents`, `tx_attempts` | Intent có actor/scope, action, idempotency key và request digest, deployment, operation ID. UNIQUE actor/scope/action/key. Attempt có intent FK, attempt ordinal, body hash, tx hash, hạn, RPC status, mã lỗi. UNIQUE deployment/tx hash và intent/ordinal. |
| `chain_events`, `chain_checkpoints`, `outbox_jobs` | Event có deployment, ledger, tx hash, event ID, schema version và payload theo whitelist. UNIQUE deployment/event ID. Checkpoint có deployment/stream/cursor. Job có loại, dedup key, retry, lease và lịch chạy. |
| `audit_events` | Actor, hành động, entity ID, outcome, request ID, timestamp, metadata tối thiểu. Chỉ ghi nối tiếp bằng tài khoản DB giới hạn quyền. |

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : "có"
  USERS ||--o{ WALLETS : "liên kết"
  WALLETS ||--o{ SESSIONS : "xác thực"
  USERS ||--o{ KYC_CASES : "nộp"
  USERS ||--o{ CONSENTS : "cấp"
  USERS ||--o{ DOCUMENTS : "sở hữu"
  DOCUMENTS ||--o{ PAYMENT_EVIDENCE : "hỗ trợ"
  CONSENTS ||--o{ PAYMENT_EVIDENCE : "cho phép"
  SCORING_POLICIES ||--o{ SCORE_ASSESSMENTS : "áp dụng"
  WALLETS ||--o{ SCORE_ASSESSMENTS : "được đánh giá"
  SCORE_ASSESSMENTS ||--o{ ASSESSMENT_EVIDENCE : "ghi đầu vào"
  PAYMENT_EVIDENCE ||--o{ ASSESSMENT_EVIDENCE : "được sử dụng"
  SCORE_ASSESSMENTS ||--o{ ATTESTATIONS : "được chứng thực"
  DEPLOYMENTS ||--o{ ATTESTATIONS : "ghi nhận"
  DEPLOYMENTS ||--o{ LOANS : "ghi nhận"
  WALLETS ||--o{ LOAN_DRAFTS : "tạo"
  LOANS ||--o{ INSTALLMENTS : "lập lịch"
  LOANS ||--o{ REPAYMENTS : "nhận"
  DEPLOYMENTS ||--o{ CHAIN_EVENTS : "phát"
  CHAIN_EVENTS ||--o| REPAYMENTS : "xác nhận"
  DEPLOYMENTS ||--o{ TX_INTENTS : "định tuyến"
  TX_INTENTS ||--o{ TX_ATTEMPTS : "thử gửi"
  DEPLOYMENTS ||--o{ CHAIN_CHECKPOINTS : "đối soát"
```

Địa chỉ lender/borrower trong projection là giá trị ledger, tách liên kết tài khoản nội bộ. Chỉ mục `loans(deployment_id, status, ledger_sequence, id)`, theo borrower/lender, `installments(loan_id, due_at)`, `outbox_jobs(status, next_attempt_at)` và `chain_events(deployment_id, ledger_sequence)`. Worker khóa hàng khi lease, dùng khóa duy nhất để loại giao dịch trùng và cập nhật projection theo thứ tự ledger/event. Không dùng kiểu xóa cascade từ tài khoản sang lịch sử tài chính đã xác nhận. Tách dữ liệu có thể xóa, keep theo căn cứ hợp lệ hoặc ẩn danh ở DB khi retention kết thúc. Thực hiện backup mã hóa, thử restore và đối soát sau restore theo [kế hoạch kiểm thử](TESTING_PLAN.md).
