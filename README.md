# Nền tảng cho vay ngang hàng dựa trên lịch sử tín nhiệm

Dự án kết nối người có nhu cầu vay vi mô ngắn hạn với cá nhân có vốn nhàn rỗi. Hóa đơn điện, nước, học phí và lịch sử trả nợ đã xác minh là đầu vào đánh giá tín nhiệm. Hồ sơ gốc nằm ngoài chuỗi. Stellar ghi nhận bằng chứng tín nhiệm và giao dịch, còn Soroban quản lý ký quỹ, giải ngân và phân bổ tiền trả nợ. Người dùng tự giữ khóa ví.

Repository đã được duyệt để khởi tạo Phase 1. Môi trường tích hợp là Stellar Testnet, dùng tài sản thử và dữ liệu phi cá nhân.

## Tài liệu

- [Đặc tả gốc](STELLAR.md) và [phân tích phạm vi, rủi ro, giả định](docs/PROJECT_ANALYSIS.md)
- [Yêu cầu và truy vết](docs/REQUIREMENTS.md)
- [Kiến trúc và luồng giao dịch](docs/ARCHITECTURE.md)
- [Mô hình dữ liệu](docs/DATABASE_DESIGN.md)
- [API](docs/API_SPECIFICATION.md)
- [Smart contract và vòng đời khoản vay](docs/SMART_CONTRACT_DESIGN.md)
- [Bảo mật, quyền riêng tư và pháp lý](docs/SECURITY_DESIGN.md)
- [Lộ trình triển khai](docs/IMPLEMENTATION_PLAN.md), [kế hoạch kiểm thử](docs/TESTING_PLAN.md) và [tiến độ](TASKS.md)

## Cấu trúc workspace

```text
.
├── STELLAR.md
├── AGENTS.md
├── README.md
├── TASKS.md
├── docs/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   └── api-types/
├── contracts/
│   ├── reputation/
│   └── escrow/
├── database/
│   └── migrations/
├── infra/
└── tests/
    └── e2e/
```

## Chạy môi trường phát triển

Cần Node.js theo `.node-version`, Corepack, Docker Compose và Rustup. `package.json` ghim pnpm và `rust-toolchain.toml` ghim Rust, Clippy, rustfmt và đích Wasm. Stellar CLI 30.0.1 dùng để build và xem giao diện contract cục bộ.

```bash
corepack enable pnpm
cp .env.example .env
pnpm install --frozen-lockfile
docker compose --env-file .env -f infra/compose.yaml up -d --wait
pnpm db:generate
pnpm dev
```

Web chạy tại `http://127.0.0.1:3000`, API tại `http://127.0.0.1:3001`. Gọi `GET /v1/health` để kiểm tra API và `GET /v1/health/ready` để chạy truy vấn PostgreSQL và xác thực passphrase của Stellar Testnet RPC. Endpoint readiness trả 503 nếu một phụ thuộc chưa sẵn sàng. Nếu đã có PostgreSQL cục bộ, tạo database riêng và đặt `DATABASE_URL` tương ứng trong `.env`. Các giá trị mẫu chỉ dành cho phát triển cục bộ.

```bash
pnpm db:validate
pnpm lint
pnpm build
cargo test --manifest-path contracts/Cargo.toml --workspace --locked
stellar contract build --manifest-path contracts/Cargo.toml --locked
pnpm smoke
```

Chạy smoke test khi web và API đang hoạt động. Có thể đặt `SMOKE_WEB_URL` và `SMOKE_API_URL` nếu dùng cổng khác. Hai contract P01 chỉ cung cấp hàm `version` để kiểm tra build và đăng ký cục bộ. Prisma mới có cấu hình datasource. Migration nghiệp vụ bắt đầu ở P02.
