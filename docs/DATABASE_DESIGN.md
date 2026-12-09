# Thiết kế cơ sở dữ liệu

Cơ sở dữ liệu quản lý dữ liệu off-chain và bản projection từ Stellar Ledger. Ở môi trường phát triển cục bộ trên Windows/Linux/macOS, dự án dùng **SQLite + Prisma ORM** (`apps/api/prisma/dev.db`) để không cần cài Docker hay PostgreSQL; cấu trúc bảng tuân chuẩn quan hệ chặt chẽ để dễ chuyển sang PostgreSQL khi triển khai thật.

## Quy ước kiểu dữ liệu tài chính (Bắt buộc)

- **Tuyệt đối không dùng `Float` cho tiền và lãi suất.**
- Số tiền lưu dưới dạng **chuỗi số nguyên đơn vị nhỏ nhất** (`String`, ví dụ `"10000000"` tương ứng `1.0000000` tài sản 7 chữ số thập phân trên Stellar) và kiểm tra miền dương hợp lệ bằng `BigInt` / `i128` trước khi lưu hoặc chuyển sang Soroban.
- Lãi suất (`rateBps`) lưu dạng số nguyên basis points (`Int`, ví dụ `1200` = `12.00%/năm`).
- Thời gian lưu UTC (`DateTime`), tách riêng `ledgerSequence` và `ledgerClosedAt` với dữ liệu đối soát từ chuỗi.

## Danh mục bảng cốt lõi (12 bảng tinh gọn)

| Bảng | Trường chính và ràng buộc |
| --- | --- |
| `users` | `id`, `status`, `rolesJson` (danh sách vai trò đã duyệt: `BORROWER`, `LENDER`, `REVIEWER`, `OPERATOR`), `createdAt`. |
| `wallets` | `userId`, `network` (mặc định `TESTNET`), `address` (`UNIQUE(network, address)`), `verifiedAt`, `revokedAt`. |
| `wallet_challenges` & `sessions` | Challenge có `nonceDigest`, `address`, `network`, `expiresAt`, `consumedAt`. Session có `userId`, `walletId`, `tokenDigest`, `expiresAt`, `revokedAt`. Consume challenge và tạo phiên trong một transaction. |
| `kyc_cases` | `userId`, `reviewerId`, `status`, `reasonCode`, `encryptedProfile`, `expectedVersion`, `reviewedAt`. Cấm reviewer tự duyệt hồ sơ của chính mình. |
| `consents` & `documents` | Consent theo `userId`, `purpose`, `sourceType`, `noticeVersion`, `grantedAt`, `revokedAt`. Document lưu `storageKey` trong thư mục cách ly, `mimeType`, `sizeBytes`, `scanStatus`, `sha256`. |
| `payment_evidence` | `userId`, `documentId`, `consentId`, `sourceType`, `obligationFingerprint`, `dueAt`, `paidAt`, `amount`, `currency`, `verificationStatus`, `reviewerId`. Chỉ chứng từ `VERIFIED` mới được chấm điểm; chống tính trùng theo `obligationFingerprint`. |
| `scoring_policies` & `score_assessments` | Policy lưu `version` duy nhất, cấu hình trọng số/ngưỡng/hạn mức JSON và `approvedAt`. Assessment lưu `userId`, `walletId`, `policyId`, `outcome`, `score`, `maxAmount`, `reasonCodesJson`, `commitment`, `evidenceCutoff`. Nếu thiếu bằng chứng/policy thì `score = null`, `maxAmount = null` và chặn vay. |
| `attestations` | `assessmentId`, `network`, `registryContractId`, `walletAddress`, `version`, `expiresAt`, `status`, `txHash`, `ledgerSequence`. `UNIQUE(registryContractId, walletAddress, version)`. |
| `loan_drafts` | `borrowerId`, `walletAddress`, `loanIdHex`, `principal`, `rateBps`, `termDays`, `purposeEncrypted`, `scheduleJson`, `termsHash`, `revision`, `status`. Bản đã ký XDR không cho sửa. |
| `loans` & `installments` | Projection theo ledger: `loanIdHex` duy nhất theo deployment, `borrowerAddress`, `lenderAddress`, `assetSacId`, `principal`, `rateBps`, `termDays`, `status`, `lastLedger`. Kỳ trả có `loanId`, `ordinal`, `dueAt`, `principalDue`, `interestDue`, `principalPaid`, `interestPaid`. |
| `repayments` | `loanId`, `paymentIdHex`, `txHash`, `eventId`, `amount`, `principalAllocated`, `interestAllocated`, `ledgerSequence`, `ledgerClosedAt`. `UNIQUE(loanId, paymentIdHex)` chống ghi trùng; `amount == principalAllocated + interestAllocated`. |
| `tx_intents`, `chain_checkpoints`, `audit_events` | `tx_intents` lưu `actorId`, `action`, `idempotencyKey`, `requestDigest`, `unsignedXdrHash`, `txHash`, `status`, `expiresAt`. `chain_checkpoints` lưu cursor quét event theo contract. `audit_events` chỉ ghi nối tiếp (append-only) cho hành động duyệt KYC, chứng từ, chấm điểm và giao dịch. |

```mermaid
erDiagram
  USERS ||--o{ WALLETS : "liên kết"
  WALLETS ||--o{ SESSIONS : "xác thực"
  USERS ||--o{ KYC_CASES : "nộp"
  USERS ||--o{ CONSENTS : "cấp"
  USERS ||--o{ DOCUMENTS : "sở hữu"
  DOCUMENTS ||--o{ PAYMENT_EVIDENCE : "hỗ trợ"
  CONSENTS ||--o{ PAYMENT_EVIDENCE : "cho phép"
  SCORING_POLICIES ||--o{ SCORE_ASSESSMENTS : "áp dụng"
  WALLETS ||--o{ SCORE_ASSESSMENTS : "được đánh giá"
  SCORE_ASSESSMENTS ||--o{ ATTESTATIONS : "chứng thực"
  WALLETS ||--o{ LOAN_DRAFTS : "tạo"
  LOANS ||--o{ INSTALLMENTS : "lập lịch"
  LOANS ||--o{ REPAYMENTS : "nhận"
```

## Xem và quản lý dữ liệu dễ dàng trên Windows

- Chạy `npm run db:studio` để mở giao diện bảng dữ liệu trực quan trên trình duyệt.
- Không xóa cascade từ `users` sang các bảng tài chính (`loans`, `repayments`, `audit_events`) để giữ toàn vẹn lịch sử đối soát.

## Dữ liệu hồ sơ mẫu

`SampleIntakeCase`, `SampleIntakeDocument` và `SampleIntakeEvent` là ba bảng SQLite dành cho quy trình mẫu. Hồ sơ lưu mã băm của mã truy cập người nộp. Chứng từ lưu ảnh chụp thông tin danh mục mẫu ở thời điểm đính kèm, gồm tiêu đề, nguồn và kỳ. Lịch sử mỗi phiên bản lưu hành động, vai trò và lý do mẫu. Khi nộp lại cùng loại chứng từ sau yêu cầu bổ sung, bản trước được giữ với trạng thái `SUPERSEDED`.

## Yêu cầu vay mẫu

`SampleLoanRequest` lưu điều khoản, phiên lập bản nháp, định danh đang có yêu cầu đã đăng, phiên giữ chỗ, các mốc thời hạn và phiên bản trạng thái. Khóa duy nhất theo `activeBorrowerKey` ngăn đăng trùng giữa hai phiên của cùng định danh. Bản nháp chưa có khóa này. Hủy hoặc hết hạn giải phóng khóa. Đăng, giữ chỗ và xử lý hết hạn dùng giao dịch SQLite và điều kiện phiên bản.

## Khóa vốn mẫu

`SampleFundingWallet` lưu số dư mô phỏng dùng chung theo định danh mẫu. `SampleLoanFunding` ghi một lần khóa vốn cho mỗi yêu cầu vay, đồng thời lưu phiên đã khóa, số gốc, hạn xác nhận và thời điểm hoàn. Cập nhật trạng thái, số dư và bản ghi khóa/hoàn thực hiện trong cùng một giao dịch. Các bảng này độc lập với dữ liệu tài sản Stellar.
