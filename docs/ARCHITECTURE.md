# Kiến trúc hệ thống

Stellar, Soroban, Hybrid và non-custodial là lựa chọn từ [STELLAR.md](../STELLAR.md). Stack ứng dụng bên dưới được tinh gọn theo quyết định **D12** trong [phân tích](PROJECT_ANALYSIS.md) để **không cần Docker**, chạy trực tiếp trên **Windows/Linux/macOS** chỉ với **Node.js LTS**, và tách riêng phần tính toán tài chính để các bạn học Fintech dễ đọc, kiểm tra và điều chỉnh.

| Lớp | Công nghệ | Lý do |
| --- | --- | --- |
| Lõi nghiệp vụ Fintech | `packages/shared` (TypeScript thuần) | Chứa công thức tính lãi đơn, chia kỳ trả nợ theo đơn vị nhỏ nhất, quy tắc chấm điểm tín nhiệm và kiểu dữ liệu dùng chung cho Web và API. Dễ đọc, dễ kiểm thử bằng unit test. |
| Web | React, Vite, TypeScript, Freighter API | Khởi động nhanh trên Windows, không lỗi hydration với ví trình duyệt Freighter, giao diện tiếng Việt, tóm tắt điều khoản trước khi ký XDR. |
| Backend | Node.js LTS, Express, TypeScript, Zod, Stellar SDK | Mã nguồn đơn giản, dễ tiếp cận cho lập trình viên mới; kiểm tra quyền, trạng thái và tích hợp worker đối soát nhẹ trong cùng tiến trình dev. |
| Lưu trữ | SQLite + Prisma ORM (dev) · Thư mục cục bộ mã hóa AES-256-GCM | Không cần cài PostgreSQL hay Docker/MinIO trên Windows; dữ liệu xem trực quan qua `npx prisma studio`. Có thể chuyển sang PostgreSQL/S3/KMS khi deploy thật. |
| Blockchain | Rust, Soroban SDK, Stellar CLI, Stellar Testnet RPC, SAC | Hai smart contract `reputation` (SBT Registry) và `escrow` (Escrow ký quỹ). Bạn làm Web/API hàng ngày chỉ cần dùng Contract ID trên Testnet qua `.env`, không bắt buộc cài Rust. |
| Môi trường | `npm` workspaces, script Node đa nền tảng, GitHub Actions | Dùng `npm` đi kèm Node.js, không dùng lệnh bash thuần (`cp`) trong setup, CI trên GitHub Actions tự kiểm tra cả TypeScript và Rust/Wasm. |

```mermaid
flowchart LR
  borrower["Người vay"] --> web["Web React + Vite"]
  lender["Người cho vay"] --> web
  web <-->|"Ký XDR tại thiết bị"| wallet["Ví Freighter"]
  web --> api["API Express + Worker nhẹ"]
  reviewer["Nhân sự xác minh"] --> api
  api --> db["SQLite dev.db / Prisma"]
  api --> files["Thư mục chứng từ cách ly (mã hóa)"]
  api <--> shared["packages/shared (Scoring & Loan Math)"]
  api --> rpc["Stellar Testnet RPC"]
  api --> oracle["Oracle Signer (khóa Testnet trong .env / KMS)"]
  oracle --> rpc
  rpc --> escrow["Soroban Escrow"]
  rpc --> reputation["SBT Registry"]
  escrow --> reputation
  escrow --> sac["SAC Testnet"]
```

## Ranh giới dữ liệu và luồng vận hành

Ledger xác định điều khoản đã ký, dòng tiền, trạng thái khoản vay và phiên bản chứng thực đã ghi. Cơ sở dữ liệu (SQLite ở dev, PostgreSQL ở production) quản lý phiên, KYC, đồng ý, bản nháp, hồ sơ chấm điểm chi tiết và trạng thái chuẩn bị/nộp giao dịch (`tx_intents`). Bản đọc công khai lấy từ projection đã đối soát theo ledger. API báo rõ mốc `asOfLedger` hoặc trạng thái khi RPC suy giảm. Hồ sơ định danh, ảnh và chứng từ nằm trong thư mục cách ly ngoài web root (mã hóa trước khi ghi đĩa), liên kết qua mã khóa ngẫu nhiên. Anchor tương lai đi qua adapter riêng khi có đối tác và hành lang pháp lý.

Credit Scoring kiểm tra sự đồng ý (`consents`), đối chiếu chủ thể, loại nghĩa vụ, hạn thanh toán, ngày thanh toán thực tế, độ mới và chống trùng lặp, rồi đóng băng snapshot đầu vào cùng phiên bản chính sách. Reviewer xác minh nguồn chứng từ và ghi lý do. Oracle kiểm tra hồ sơ đã duyệt, tính lại theo đúng hàm xác định trong `packages/shared` và ký xuất bản lên `SBT Registry`. Khi khoản vay kết thúc trên chuỗi, worker đối soát ghi nhận sự kiện để cập nhật lịch sử tín nhiệm ở phiên bản tiếp theo.

```mermaid
sequenceDiagram
  actor B as Người vay
  participant A as Web và API
  participant V as Reviewer và Scoring
  participant O as Oracle
  participant S as SBT Registry
  B->>A: Ký thử thách ví, đồng ý và gửi chứng từ
  A->>V: Lưu hồ sơ cách ly và đưa vào hàng chờ xác minh
  alt Nguồn và chính sách hợp lệ
    V->>O: Snapshot đã duyệt
    O->>S: Ký xuất bản phiên bản chứng thực
    S-->>A: Sự kiện qua Testnet RPC
    A-->>B: Kết quả, hạn mức và trạng thái đồng bộ
  else Thiếu bằng chứng hoặc chính sách
    V-->>A: Lý do và trạng thái hồ sơ
    A-->>B: Yêu cầu bổ sung hoặc chặn cấp hạn mức
  end
```

```mermaid
sequenceDiagram
  actor B as Người vay
  actor L as Người cho vay
  participant A as Web và API
  participant E as Escrow qua Stellar RPC
  B->>A: Tạo bản nháp và ký XDR mở khoản
  A->>E: Nộp giao dịch (LoanOpened)
  L->>A: Xem điều khoản và ký cấp đủ vốn
  A->>E: Nộp giao dịch (LoanFunded)
  alt Người vay ký nhận trước hạn
    B->>A: Ký giao dịch nhận vốn
    A->>E: Giải ngân qua SAC (LoanDisbursed)
    loop Thanh toán theo lịch
      B->>A: Ký trả gốc và lãi
      A->>E: Nộp giao dịch trả nợ (LoanRepaid / LoanSettled)
    end
  else Hết hạn nhận
    A->>E: Kích hoạt hoàn vốn
    E-->>A: Hoàn trả cho lender qua SAC (LoanRefunded)
  end
```

## Điều phối giao dịch Stellar

1. Backend dựng ý định giao dịch (`tx_intents`), kiểm tra tài khoản, trustline và mô phỏng Soroban qua Stellar Testnet RPC.
2. Backend trả `unsignedXdr` cùng `summary` tiếng Việt (hợp đồng, tài sản, số tiền, người nhận, điều khoản, phí dự kiến) để Freighter hiển thị rõ cho người dùng ký.
3. Backend xác minh XDR trả về khớp thân giao dịch đã chuẩn bị, đúng mạng `TESTNET` (chặn tuyệt đối `PUBLIC` ở môi trường demo) và đúng chữ ký trước khi gửi lên RPC.
4. Worker nhẹ trong API định kỳ quét sự kiện contract theo `chain_checkpoints`, đảm bảo idempotent khi nhận trùng sự kiện hoặc RPC gián đoạn.
