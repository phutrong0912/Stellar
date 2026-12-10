# Nền tảng P2P Micro Lending dựa trên Điểm tín nhiệm On-chain (Stellar & Soroban)

Dự án kết nối người có nhu cầu vay vi mô ngắn hạn (sinh viên, người trẻ mới đi làm, lao động tự do) với người cho vay có vốn nhàn rỗi, sử dụng dữ liệu thanh toán sinh hoạt thực tế (học phí, tiền điện, tiền nước, lịch sử trả nợ) để tạo **Điểm tín nhiệm On-chain (SBT)** trên **Stellar Testnet** và tự động hóa dòng tiền qua **Soroban Smart Contract Escrow**.

> - Chạy trực tiếp trên Windows (PowerShell / CMD), macOS hoặc Linux chỉ với **Node.js**.
> - Dữ liệu lưu trong tệp SQLite cục bộ (`apps/api/prisma/dev.db`), xem bảng trực quan trên trình duyệt bằng 1 lệnh.
> - Phần **tính lãi đơn, lịch trả nợ, quy tắc chấm điểm tín nhiệm** nằm gọn trong `packages/shared/` để các bạn học Fintech dễ đọc và kiểm tra.

---

## 1. Hướng dẫn cài đặt và chạy nhanh trên Windows

[Hướng dẫn cài Varial, chạy code và thử ca Xưởng in Mộc trên Testnet](docs/HUONG_DAN_DEMO_TESTNET.md).

### Yêu cầu duy nhất để chạy Web & API
1. Cài **Node.js LTS (v22 trở lên)** từ [nodejs.org](https://nodejs.org/) (tải bản `.msi` cho Windows và bấm Next cho đến khi xong).
2. Cài extension ví **Freighter** trên Chrome/Edge và bật chế độ **Testnet** (dùng để test đăng nhập & ký giao dịch sau này).

Nếu thư mục tạm của Windows không truy cập được, setup tự dùng `storage/prisma-tmp` trong repo. Khi cần tạo SQLite mới trên Windows, setup chuẩn bị tệp trước rồi để Prisma tạo các bảng. Cấu hình SQLite trong `.env` vẫn được dùng cho cả setup và API.

*(Lưu ý: Bạn làm Web/API **không cần cài Docker** và **không cần cài Rust** để chạy dự án hàng ngày, vì Web/API giao tiếp trực tiếp với Stellar Testnet RPC công khai qua `.env`.)*

### Các bước chạy (gõ trong PowerShell hoặc Terminal của VS Code)

```powershell
git clone --branch feat/sample-onboarding-review https://github.com/phutrong0912/Stellar.git
cd Stellar
npm ci
npm run setup
npm run dev
```

Với máy đã có repo, cập nhật nhánh `feat/sample-onboarding-review`, tắt tiến trình Web/API rồi chạy lại `npm ci` và `npm run setup`. Setup cập nhật Prisma Client và schema SQLite. Trên Windows, đóng phiên chạy dùng cùng Prisma Client trước khi tạo lại client để tránh khóa DLL.

Sau `npm run dev`, mở địa chỉ **Local** Vite in trong terminal. Web ưu tiên cổng 3000 và tìm cổng trống khác nếu cổng này đang bận, luôn bỏ qua cổng dành cho API. Vite chuyển các yêu cầu `/v1` sang API. Trên Windows, lệnh dùng cách nạp cấu hình Vite trực tiếp và xử lý đường dẫn dependency trong thư mục bị giới hạn quyền đọc.

- **Kiểm tra API** tại `http://localhost:3001/v1/health`.
- **Kiểm tra SQLite và Stellar Testnet RPC** tại `http://localhost:3001/v1/health/ready`.
- **Mở Prisma Studio** bằng `npm run db:studio`.

Nếu cổng API 3001 đang bận, đổi `PORT` trong `.env` rồi chạy lại `npm run dev`. Cả API và Web dùng cùng giá trị này để tự kết nối.

### Mô phỏng khoản vay tVND

Mở mục **Hạn mức và lịch trả góp**. Ca mặc định lấy số liệu đã xác nhận từ Fintech, gồm thu nhập 10 triệu, chi phí 5 triệu, nợ đang trả 1 triệu mỗi tháng và khoản vay mẫu 3 triệu trong 3 tháng. Có thể chọn hạng mẫu và sửa số liệu để thử trần vay, lãi suất, lịch trả và giới hạn theo dòng tiền.

Hạn mức và số tiền vay trên màn hình được làm tròn xuống hàng nghìn tVND. Gốc và lãi từng kỳ vẫn tính đến 1 tVND. Chọn **Điểm tín nhiệm** để xem bảng điểm và các ca quá hạn, trả bù, chưa từng vay hoặc còn thiếu tỷ lệ xác minh nguồn thu. Hạng nhập trong mô phỏng hạn mức tách khỏi hồ sơ vay và giao dịch Stellar.

### Tài khoản thử nghiệm

Sau `npm run setup`, cấp hai tài khoản nhân viên từ một terminal khác. Các lệnh in mật khẩu sinh ngẫu nhiên.

```powershell
npm run auth:create-reviewer -- demo-reviewer
npm run auth:create-reviewer -- demo-risk-manager RISK_MANAGER
```

Người vay và người cho vay tự đăng ký trên giao diện. Tài khoản trình diễn từ xa, dữ liệu SQLite và khóa ví thử của máy demo được cấp riêng cho đội.

1. **Người vay** đăng ký và kết nối Freighter (Varial) trên Stellar Testnet. Ký thông điệp để xác minh địa chỉ ví. Chọn một trong ba nhóm gồm người hưởng lương, hộ/cá nhân kinh doanh hoặc doanh nghiệp siêu nhỏ/mới thành lập. Chọn nhóm doanh nghiệp để thử ca **Xưởng in Mộc**. Đồng ý xử lý dữ liệu mẫu, thêm chứng từ rồi gửi duyệt.
2. **Người duyệt** dùng tài khoản đã cấp ở một cửa sổ riêng. Vào **Hàng chờ duyệt hồ sơ**, mở ca Xưởng in Mộc và chọn **Xem chứng từ mẫu** ở từng mục để xem đủ năm bản tóm tắt. Đối chiếu xong, chọn xác minh hoặc yêu cầu bổ sung kèm lý do.
3. **Người vay** mở **Hồ sơ và chứng từ**, tải lại hồ sơ và thực hiện bổ sung nếu có. Khi hồ sơ đã xác minh, mở **Kết quả tín nhiệm** để xem điểm, hạng và cách chấm. Trong **Khoản vay và trả nợ**, chọn kỳ hạn để xem hạn mức và lịch trả, lưu bản nháp, xác nhận điều khoản và đăng.
4. **Người cho vay** đăng ký vai Người cho vay trong hồ sơ trình duyệt khác. Mở **Cấp vốn mẫu**, giữ chỗ, xác nhận điều khoản và khóa đủ vốn.
5. **Người vay** tải lại yêu cầu và chọn **Hủy và yêu cầu hoàn vốn**. **Người cho vay** tải lại danh sách rồi chọn **Nhận hoàn vốn mẫu**.

Trong chế độ mô phỏng, mỗi người cho vay bắt đầu với 10 triệu tVND. Yêu cầu chờ vốn tối đa 72 giờ, giữ chỗ tối đa 30 phút trong thời hạn cấp vốn và chuyển sang chờ hoàn nếu quá 24 giờ sau khi khóa. Tiền mẫu và chứng từ mẫu lưu trong SQLite. Ca Xưởng in Mộc có dữ liệu thực thu, chi phí và công nợ giả lập. Các mức điểm định tính và lãi suất là tham số minh họa cho demo.

Ca ngày 91 và quỹ dự phòng trong bản trình diễn dùng đồng hồ và ledger mô phỏng. Trả trước một phần và cơ cấu nợ lưu phiên bản lịch trong SQLite để đối chiếu. Trên Stellar Testnet, luồng Escrow hiện hỗ trợ khóa vốn, giải ngân, trả nguyên từng kỳ, tất toán và hoàn vốn.

Trong **Hồ sơ và chứng từ**, người vay có thể tải tệp thử PDF, PNG hoặc JPEG tối đa 5 MB. Chọn loại tương ứng cho chứng từ bắt buộc hoặc chọn **Chứng từ khác** và nhập tên. Người nộp và người duyệt có thể tải bản đính kèm để mở bằng ứng dụng trên máy. Lệnh `npm run setup` tạo khóa mã hóa cục bộ trong `.env` nếu chưa có. Giữ nguyên khóa khi dùng lại SQLite.

### Cấp vốn và giải ngân trên Stellar Testnet

Chế độ `MOCK` vẫn dùng để thử luồng cục bộ. Bật `SETTLEMENT_MODE=TESTNET` trước khi tạo yêu cầu mới để thử giao dịch thật trên mạng thử nghiệm. Chuẩn bị một tài sản Stellar cổ điển mã `TVND`, triển khai SAC của tài sản, rồi triển khai hợp đồng `contracts/escrow` với địa chỉ SAC và khóa công khai Ed25519 của tài khoản xác thực Testnet. Điền `ESCROW_CONTRACT_ID`, `TESTNET_TVND_ISSUER` và `TESTNET_ESCROW_SIGNER` vào cấu hình API. API kiểm tra mạng, khóa xác thực và SAC trên hợp đồng.

Mỗi bên kết nối ví Testnet riêng có XLM thử để trả phí và trustline TVND đúng nhà phát hành. Người cho vay cần đủ TVND và người vay cần đủ hạn mức của trustline để nhận. Sau khi người cho vay giữ chỗ, dùng **Ký ví cấp vốn vào Escrow**. Khi Stellar xác nhận, người vay tải lại và chọn **Ký ví nhận tiền giải ngân**. Trạng thái cuối và liên kết giao dịch xuất hiện sau khi API đối soát Testnet. Người vay có 24 giờ để ký nhận. Khi hết hạn, tiền trở về ví cấp vốn qua thao tác hoàn vốn của hợp đồng.

Lịch trả từng kỳ được hỗ trợ từ `p2p-escrow-v2`. Dùng Escrow v3 cho ca thử có chứng thực tín nhiệm. Sau giải ngân, màn hình **Lịch trả gốc và lãi** hiển thị số tiền từng kỳ. Người vay chuẩn bị thêm TVND thử để trả phần lãi cùng phí mạng bằng XLM thử. Chọn **Ký ví trả kỳ** cho kỳ tiếp theo và đợi Stellar xác nhận. Có thể trả các kỳ liên tiếp để chạy demo. Số tiền gốc/lãi từng kỳ đã chốt vẫn giữ nguyên. Cả hai bên thấy **Đã tất toán** sau kỳ cuối.

### Chứng thực tín nhiệm và Escrow có xác minh trên chuỗi

Để thử luồng đầy đủ trên Testnet, triển khai `reputation` với địa chỉ Oracle và triển khai Escrow v3 với địa chỉ registry đó, địa chỉ hợp đồng tài sản TVND và khóa công khai của bộ ký cấp vốn. Điền `REPUTATION_CONTRACT_ID`, `TESTNET_REPUTATION_ORACLE` (khóa bí mật của ví thử dùng để đăng chứng thực), `REPUTATION_COMMITMENT_KEY` (32 byte ngẫu nhiên dạng hex) và các biến Escrow ở trên. Ví Oracle cần XLM thử để gửi giao dịch.

Sau khi hồ sơ được duyệt, Oracle đăng chứng thực gồm hạng tín nhiệm, giới hạn vay, thời hạn và mã cam kết có khóa. Chứng từ và điểm chi tiết lưu ngoài chuỗi. Nếu giao dịch chưa được đăng, mở **Kết quả tín nhiệm → Đồng bộ chứng thực** để thử lại. Khi đăng yêu cầu Testnet, API yêu cầu chứng thực hiện hành. Escrow v3 tự đọc registry lúc khóa vốn và lúc giải ngân. Sau mỗi kỳ trả được đối soát, Oracle cập nhật phiên bản khi kết quả thay đổi.

Giữ riêng database và cấu hình từng đợt demo. Escrow v2 dùng cho các khoản đã khóa bằng v2. V3 giữ quy tắc trả nguyên kỳ và chuyển gốc/lãi cho người cho vay. Anchor, tỷ lệ trích phí và phân bổ tiền thu hồi sau khi quỹ đã bù vẫn theo phạm vi chốt trong báo cáo.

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
