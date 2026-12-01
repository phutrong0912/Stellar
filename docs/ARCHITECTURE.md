# Kiến trúc hệ thống

Stellar, Soroban, Hybrid và non-custodial là lựa chọn từ nguồn. Stack ứng dụng bên dưới là đề xuất. Thiết kế MVP dùng một tài sản thử và một lender mỗi khoản theo D01–D11 tại [phân tích](PROJECT_ANALYSIS.md).

| Lớp | Công nghệ | Lý do |
| --- | --- | --- |
| Web | Next.js, React, TypeScript, Freighter | Web tiếng Việt, chia sẻ kiểu với API, ký XDR tại ví. Albedo là ứng viên từ nguồn, cần đánh giá riêng. |
| Backend | Node.js LTS, NestJS, REST/OpenAPI, Stellar JS SDK | Modular monolith, ranh giới rõ cho định danh, chứng từ, tín nhiệm, khoản vay và giao dịch. Worker chạy tiến trình riêng cùng codebase. |
| Lưu trữ | PostgreSQL, Prisma, object storage tương thích S3 và KMS | Ràng buộc giao dịch, outbox và đối soát trong PostgreSQL. Tệp chứng từ nằm trong bucket riêng, khóa do KMS quản lý. |
| Blockchain | Rust, Soroban SDK, Stellar CLI, Stellar RPC, SAC | Rust/Wasm cho hai contract. RPC mô phỏng, nộp, truy vấn kết quả và sự kiện. SAC chuyển tài sản atomically với thay đổi trạng thái. |
| Môi trường | pnpm workspace, Cargo workspace, Docker Compose, GitHub Actions theo nền tảng repo | Phát triển cục bộ, phiên bản ghim ở P01, CI tách khóa deploy và môi trường demo Testnet. |

```mermaid
flowchart LR
  borrower["Người vay"] --> web["Web Next.js"]
  lender["Người cho vay"] --> web
  web <-->|"Ký tại thiết bị"| wallet["Freighter"]
  web --> api["API NestJS"]
  reviewer["Nhân sự xác minh"] --> api
  api --> pg["PostgreSQL"]
  api --> files["Kho chứng từ riêng"]
  source["Nguồn chứng từ được duyệt"] --> api
  worker["Worker đối soát"] <--> pg
  api --> rpc["Stellar RPC"]
  worker <--> rpc
  pg --> oracle["Oracle Verifier"]
  oracle --> signer["Signer KMS hoặc HSM"]
  oracle --> rpc
  rpc --> escrow["Soroban Escrow"]
  rpc --> reputation["SBT Registry"]
  escrow --> reputation
  escrow --> sac["SAC Testnet"]
```

## Ranh giới và dữ liệu

Ledger xác định điều khoản đã ký, dòng tiền, trạng thái khoản vay và phiên bản chứng thực đã ghi. PostgreSQL xác định phiên, KYC, đồng ý, bản nháp, bản đầy đủ của đánh giá và các ý định gửi. Bản đọc công khai lấy từ projection theo ledger và danh sách trường được phép. API báo ledger đã đồng bộ, trạng thái còn chờ hoặc RPC suy giảm. Hồ sơ định danh, ảnh và chứng từ nằm trong kho riêng, liên kết qua khóa đối tượng khó đoán. Anchor tương lai đi qua adapter với phạm vi SEP và đối tác được xác nhận. Trạng thái chuyển đổi của Anchor và trạng thái khoản vay có vòng đời độc lập.

Credit Scoring kiểm tra sự đồng ý, đối chiếu chủ thể, loại nghĩa vụ, đến hạn, đã trả, độ mới và trùng lặp, rồi đóng băng snapshot đầu vào cùng phiên bản chính sách. Reviewer xác minh nguồn và ghi lý do. Oracle kiểm tra hồ sơ được duyệt, tính lại hoặc kiểm tra kết quả xác định theo cùng policy, sau đó ký xuất bản. Version kết thúc khoản vay được tạo từ sự kiện đã đối soát và chính sách được duyệt, có dedup theo event. Xem [quyền riêng tư](SECURITY_DESIGN.md).

```mermaid
sequenceDiagram
  actor B as Người vay
  participant A as Web và API
  participant V as Reviewer và Scoring
  participant O as Oracle
  participant S as SBT Registry
  B->>A: Ký thử thách ví, đồng ý và gửi chứng từ
  A->>V: Chuyển hồ sơ cách ly tới hàng chờ xác minh
  alt Nguồn và chính sách hợp lệ
    V->>O: Snapshot đã duyệt
    O->>S: Ký xuất bản phiên bản chứng thực
    S-->>A: Sự kiện qua RPC và worker
    A-->>B: Kết quả và trạng thái đồng bộ
  else Thiếu bằng chứng hoặc chính sách
    V-->>A: Lý do và trạng thái hồ sơ
    A-->>B: Yêu cầu bổ sung hoặc chờ duyệt
  end
```

```mermaid
sequenceDiagram
  actor B as Người vay
  actor L as Người cho vay
  participant A as Web và API
  participant E as Escrow qua Stellar RPC
  participant W as Worker
  B->>A: Tạo bản nháp và ký XDR mở khoản
  A->>E: Nộp giao dịch
  E-->>W: LoanOpened
  L->>A: Xem điều khoản và ký cấp toàn bộ vốn
  A->>E: Nộp giao dịch
  E-->>W: LoanFunded
  alt Người vay ký nhận trước hạn
    B->>A: Ký giao dịch nhận vốn
    A->>E: Giải ngân qua SAC
    E-->>W: LoanDisbursed
    loop Thanh toán theo lịch
      B->>A: Ký trả gốc và lãi
      A->>E: Nộp giao dịch trả nợ
      E-->>W: LoanRepaid và LoanSettled nếu đủ
    end
  else Hết hạn nhận
    W->>E: Kích hoạt hoàn vốn
    E-->>W: LoanRefunded khi SAC chuyển thành công
  end
```

## Điều phối giao dịch và vận hành

Build ý định nghiệp vụ, đọc tài khoản và trustline, mô phỏng Soroban, lắp footprint/auth và hạn hiệu lực, rồi cho ví hiển thị hợp đồng, tài sản, số tiền, người nhận, điều khoản và phí. Backend kiểm tra cấu trúc XDR và hash thân giao dịch đã chuẩn bị, chữ ký/ủy quyền phù hợp loại endpoint và network, rồi nộp. Một XDR hết hạn cần nonce/sequence và mô phỏng mới, cùng ID nghiệp vụ khi thử lại. Nộp lại cùng XDR khi trạng thái chưa rõ. Lỗi sequence do hai giao dịch cùng ví chỉ được dựng lại sau khi xác minh attempt cũ không còn khả năng thành công hoặc dựa vào khóa chống trùng ở contract tương ứng. Giao dịch qua RPC trực tiếp vẫn phải xuất hiện trong projection nếu hợp lệ. Vai trò LENDER ở API kiểm soát luồng ứng dụng. Trên Testnet, contract cho bất kỳ ví nào đủ điều kiện kỹ thuật và ký hợp lệ cấp vốn, vì role API không được đọc trên chuỗi. Nếu cần giới hạn người cho vay ở môi trường thật, phải duyệt cơ chế chứng thực quyền ở cấp contract trước khi deploy.

Worker ưu tiên poll giao dịch đã biết và quét event theo cursor, lưu event cùng projection/cursor trong một giao dịch SQL. Sau gián đoạn, replay và đối chiếu snapshot contract. Nếu lịch sử RPC hết cửa sổ retention, backfill từ nguồn lưu trữ tin cậy hoặc ghi rõ khoảng thiếu và chặn tính điểm dựa trên khoảng đó. Mỗi lần redeploy/reset dùng deployment ID mới, vô hiệu cursor/ý định cũ và hiển thị lịch sử thử cũ riêng. Theo dõi lỗi signer, độ trễ ingest, TTL và refund/disbursement bị chặn. RPO, RTO và ngưỡng hiệu năng chờ chốt.

Tài liệu kỹ thuật tham chiếu. [Ký XDR bằng Freighter](https://developers.stellar.org/docs/build/guides/freighter/sign-soroban-xdrs) · [Lưu trữ Soroban](https://developers.stellar.org/docs/learn/fundamentals/contract-development/storage).
