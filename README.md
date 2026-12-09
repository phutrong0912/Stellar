# Nền tảng P2P Micro Lending dựa trên Điểm tín nhiệm On-chain (Stellar & Soroban)

Dự án kết nối người có nhu cầu vay vi mô ngắn hạn (sinh viên, người trẻ mới đi làm, lao động tự do) với người cho vay có vốn nhàn rỗi, sử dụng dữ liệu thanh toán sinh hoạt thực tế (học phí, tiền điện, tiền nước, lịch sử trả nợ) để tạo **Điểm tín nhiệm On-chain (SBT)** trên **Stellar Testnet** và tự động hóa dòng tiền qua **Soroban Smart Contract Escrow**.

> - Chạy trực tiếp trên Windows (PowerShell / CMD), macOS hoặc Linux chỉ với **Node.js**.
> - Dữ liệu lưu trong tệp SQLite cục bộ (`apps/api/prisma/dev.db`), xem bảng trực quan trên trình duyệt bằng 1 lệnh.
> - Phần **tính lãi đơn, lịch trả nợ, quy tắc chấm điểm tín nhiệm** nằm gọn trong `packages/shared/` để các bạn học Fintech dễ đọc và kiểm tra.

---

## 1. Hướng dẫn cài đặt và chạy nhanh trên Windows

### Yêu cầu duy nhất để chạy Web & API
1. Cài **Node.js LTS (v20 trở lên)** từ [nodejs.org](https://nodejs.org/) (tải bản `.msi` cho Windows và bấm Next cho đến khi xong).
2. Cài extension ví **Freighter** trên Chrome/Edge và bật chế độ **Testnet** (dùng để test đăng nhập & ký giao dịch sau này).

Nếu thư mục tạm của Windows không truy cập được, setup tự dùng `storage/prisma-tmp` trong repo. Khi cần tạo SQLite mới trên Windows, setup chuẩn bị tệp trước rồi để Prisma tạo các bảng. Cấu hình SQLite trong `.env` vẫn được dùng cho cả setup và API.

*(Lưu ý: Bạn làm Web/API **không cần cài Docker** và **không cần cài Rust** để chạy dự án hàng ngày, vì Web/API giao tiếp trực tiếp với Stellar Testnet RPC công khai qua `.env`.)*

### Các bước chạy (gõ trong PowerShell hoặc Terminal của VS Code)

```powershell
# 1. Cài dependencies, tự tạo file .env và khởi tạo database SQLite cục bộ
npm run setup

# 2. Chạy đồng thời Web (cổng 3000) và API (cổng 3001)
npm run dev
```

Mở trình duyệt vào:
- **Giao diện Web:** `http://localhost:3000`
- **Kiểm tra API:** `http://localhost:3001/v1/health`
- **Kiểm tra kết nối DB + Stellar Testnet RPC:** `http://localhost:3001/v1/health/ready`
- **Mở giao diện xem Database (Prisma Studio):** `npm run db:studio`

### Mô phỏng khoản vay tVND

Mở mục **Mô phỏng hạn mức và lịch trả góp tVND**. Ca mặc định lấy số liệu đã xác nhận từ Fintech, gồm thu nhập 10 triệu, chi phí 5 triệu, nợ đang trả 1 triệu mỗi tháng và khoản vay mẫu 3 triệu trong 3 tháng. Có thể chọn hạng mẫu và sửa số liệu để thử trần vay, lãi suất, lịch trả và giới hạn theo dòng tiền.

Hạn mức và số tiền vay trên màn hình được làm tròn xuống hàng nghìn tVND. Gốc và lãi từng kỳ vẫn tính đến 1 tVND. Chọn **Chấm điểm tín nhiệm theo ca mẫu** để xem bảng điểm và các ca quá hạn, trả bù, chưa từng vay hoặc còn thiếu tỷ lệ xác minh nguồn thu. Hạng nhập trong mô phỏng hạn mức tách khỏi hồ sơ vay và giao dịch Stellar.

### Đăng yêu cầu vay và giữ chỗ mẫu

Từ hai hồ sơ đã xác minh với định danh mẫu khác nhau, mở mục **Đăng yêu cầu vay mẫu**. Dùng An hoặc Bình, lưu bản nháp, kiểm tra điều khoản, đánh dấu đồng ý và đăng. Từ hồ sơ còn lại, tải danh sách rồi bấm **Giữ chỗ**. Mỗi định danh chỉ có một yêu cầu đã đăng. Hạn cấp vốn là 72 giờ, thời hạn giữ chỗ là tối đa 30 phút và không vượt hạn cấp vốn. Khi giữ chỗ hết hạn, khoản vay có thể quay lại danh sách chờ cấp vốn.

Đây là luồng giả lập có lưu trạng thái SQLite. An và Bình dùng kết quả xác minh nguồn thu 100% được cung cấp trong ca Fintech. Hồ sơ chưa có tỷ lệ đó không thể đăng. Xác nhận bằng phiên mẫu thay cho ký ví trong luồng này. Sau khi giữ chỗ, người cho vay có thể xác nhận điều khoản và bấm **Khóa đủ vốn mẫu**. Mỗi định danh có số dư mô phỏng ban đầu 10 triệu tVND. Người vay có thể hủy để yêu cầu hoàn vốn. Hết 24 giờ kể từ lúc khóa, tải lại để thấy yêu cầu chờ hoàn. Người đã khóa vốn bấm **Nhận hoàn vốn mẫu** để nhận lại toàn bộ số tiền. Bước này chỉ dùng SQLite, chưa giải ngân hoặc chuyển tài sản trên Stellar.

### Hồ sơ và duyệt chứng từ mẫu

Chạy lại `npm run setup` để bổ sung các bảng SQLite và tạo `SAMPLE_REVIEWER_TOKEN` trong tệp `.env` cục bộ. Khởi động lại Web/API, mở mục **Hồ sơ vay mẫu và duyệt chứng từ** rồi thử theo thứ tự:

1. Chọn người nộp giả lập, thêm chứng từ có sẵn và gửi duyệt. Trình duyệt giữ quyền truy cập hồ sơ để tải lại sau.
2. Ở ô người duyệt, nhập giá trị `SAMPLE_REVIEWER_TOKEN` từ `.env`, chọn hồ sơ đã gửi và chọn **Yêu cầu bổ sung** kèm lý do.
3. Ở ô người nộp, bấm **Tải lại hồ sơ**, thêm chứng từ mẫu hoặc nộp lại một mẫu cũ, rồi gửi lại.
4. Ở ô người duyệt, tải lại danh sách và xác minh hoặc đánh dấu hồ sơ không hợp lệ. Hai bên có thể xem lịch sử sau khi tải lại.

Chỉ sử dụng dữ liệu giả lập. Chứng từ có sẵn là bản ghi mẫu, gồm loại, nguồn và kỳ, lưu trong SQLite. Ghi chú cũng chỉ dùng thông tin giả lập. Hồ sơ này không cấp điểm hoặc hạn mức.

---

## 2. Bản đồ dự án (Dành cho cả nhóm Fintech và IT)

```text
.
├── STELLAR.md                 # Đặc tả gốc của dự án (giữ nguyên, không sửa)
├── TASKS.md                   # Bảng theo dõi tiến độ từng pha P01–P06
├── docs/                      # Tài liệu thiết kế chi tiết bằng tiếng Việt
├── packages/
│   └── shared/                # [Fintech chú ý] Công thức lãi, chia kỳ trả nợ, quy tắc chấm điểm & kiểu dữ liệu dùng chung
├── apps/
│   ├── api/                   # Backend Express + TypeScript + Prisma (SQLite) + kết nối Stellar Testnet
│   └── web/                   # Frontend React + Vite + TypeScript (Giao diện tiếng Việt + Freighter)
├── contracts/
│   ├── reputation/            # Smart Contract Soroban: SBT Registry (lưu phiên bản điểm tín nhiệm)
│   └── escrow/                # Smart Contract Soroban: Escrow (khóa vốn, giải ngân, trả nợ, hoàn vốn)
└── scripts/                   # Các script chạy đa nền tảng (Windows/Linux/macOS)
```

---

## 3. Các lệnh kiểm tra thường dùng

```powershell
npm test          # Chạy unit test (công thức tài chính, scoring, validate)
npm run lint      # Kiểm tra chuẩn code TypeScript
npm run build     # Build thử toàn bộ shared, api và web
npm run smoke     # Kiểm tra nhanh Web + API + DB + Stellar Testnet RPC (chạy khi npm run dev đang bật)
```

### Phần Smart Contract (Chỉ cần khi sửa mã Rust trong `contracts/`)
Nếu bạn cần tự biên dịch Smart Contract Soroban trên máy:
1. Cài Rust (`rustup`), thêm target `rustup target add wasm32v1-none`.
2. Cài bản phát hành sẵn của **Stellar CLI 30.0.1** (trên Windows có thể dùng `winget` hoặc tải file `.exe` từ GitHub `stellar/stellar-cli` để không phải biên dịch từ đầu).
3. Chạy kiểm thử và build `.wasm`:

```powershell
cargo test --manifest-path contracts/Cargo.toml --workspace
stellar contract build --manifest-path contracts/Cargo.toml
```

---

## 4. Tài liệu thiết kế chi tiết

- [Đặc tả gốc](STELLAR.md) và [Phân tích phạm vi, rủi ro, quyết định D01–D12](docs/PROJECT_ANALYSIS.md)
- [Yêu cầu hệ thống (F01–F06, N01–N05)](docs/REQUIREMENTS.md)
- [Kiến trúc hệ thống](docs/ARCHITECTURE.md)
- [Thiết kế cơ sở dữ liệu](docs/DATABASE_DESIGN.md)
- [Đặc tả REST API](docs/API_SPECIFICATION.md)
- [Thiết kế Soroban Smart Contract](docs/SMART_CONTRACT_DESIGN.md)
- [Bảo mật, quyền riêng tư và pháp lý](docs/SECURITY_DESIGN.md)
- [Lộ trình triển khai](docs/IMPLEMENTATION_PLAN.md) · [Kế hoạch kiểm thử](docs/TESTING_PLAN.md) · [Tiến độ](TASKS.md)
