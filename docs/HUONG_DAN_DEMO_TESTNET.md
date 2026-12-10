# Hướng dẫn thử Stellar P2P trên Testnet

Kịch bản dùng xuyên suốt là **Xưởng in Mộc**, nhóm **Doanh nghiệp siêu nhỏ hoặc mới thành lập**, vay **3.000.000 TVND trong 3 tháng** để chi phí kinh doanh. Tất cả tài sản và chứng từ dùng ở đây đều là dữ liệu thử nghiệm.

## 1. Cài ví và chọn Testnet

1. Trên Chrome hoặc Edge, cài **Varial Wallet** của **Stellar Development Foundation**, tên cũ là Freighter. Ghim tiện ích qua biểu tượng mảnh ghép để dễ mở. [Cài từ Chrome Web Store](https://chromewebstore.google.com/detail/varial-wallet/bcacfldlkkdogcmkkibnjlakofdplcbk)
2. Mở tiện ích. Nếu lần đầu sử dụng, chọn **Create wallet**, đặt mật khẩu mở tiện ích và làm các bước khởi tạo trên màn hình. Mục **Import wallet** ở màn hình đầu dùng cho cụm từ khôi phục. [Tài liệu Varial về khôi phục ví](https://help.varialwallet.com/article/iev57sxvkc-import-an-existing-wallet)
3. Trong tiện ích, mở **Settings → Network → Testnet**. Kiểm tra **Current Network** đang là **Testnet** trước mỗi lượt ký. [Thay đổi menu theo phiên bản Varial](https://varialwallet.com/changelog)
4. Để dùng hai ví thử đã được cấp, bấm tên ví hoặc biểu tượng tài khoản phía trên → **Add wallet → Import a Stellar secret key**. Dán khóa `S…` của **Người vay** vào ô **Your Stellar secret key**, nhập mật khẩu của tiện ích nếu được hỏi, rồi bấm **Import**. Thực hiện tương tự với khóa **Người cho vay**. Có thể đổi tên hai ví trong tiện ích để dễ nhận ra. [Thông báo chính thức về nhập khóa trên Varial](https://stellar.org/blog/foundation-news/freighter-is-now-varial) · [Mã màn hình nhập khóa](https://github.com/stellar/freighter/blob/master/extension/src/popup/views/AddAccount/ImportAccount/index.tsx)
5. So địa chỉ `G…` hiện trong tiện ích với địa chỉ của vai tương ứng trong tệp ví thử. Khóa `S…` chỉ nhập trong tiện ích. Trang Stellar của nhóm chỉ xin địa chỉ công khai và chữ ký. [Cách kết nối ứng dụng với Varial](https://help.varialwallet.com/article/y848tzczm2-how-do-i-connect-to-dapps)

**Cách đổi vai.** Có thể dùng hai hồ sơ Chrome hoặc Edge, mỗi hồ sơ nhập một ví. Nếu dùng chung một hồ sơ trình duyệt, hãy đăng xuất khỏi web, đổi ví đang chọn trong Varial rồi đăng nhập bằng tài khoản web mới. Người duyệt dùng tài khoản web được cấp và có thể mở ở cửa sổ ẩn danh riêng.

## 2. Chọn cách bắt đầu

### Dùng tài khoản sẵn trên máy đang chạy demo

Mở [http://localhost:3050/](http://localhost:3050/) bằng trình duyệt vừa cài ví. Dùng thông tin đăng nhập `tn-xuong-moc`, `tn-nguoi-duyet`, `tn-nguoi-cho-vay` được gửi riêng. Hai tài khoản người vay và người cho vay đã liên kết đúng ví thử, vì vậy ở **Ví Testnet** sẽ thấy **Đã xác minh ví**. Vẫn cần nhập ví tương ứng vào Varial để ký các giao dịch sau. Người vay bắt đầu thử ở bước tạo hồ sơ.

Cổng `3050` chạy Stellar Testnet. Cổng `3002` trên máy demo dùng vốn mô phỏng. `localhost` luôn chỉ máy đang mở trình duyệt. Thành viên ở máy khác chạy bản riêng theo mục 4.

### Tạo mới từ đăng ký

1. **Người vay** mở trang → **Đăng ký → Người vay**. Nhập tên mới, mật khẩu ít nhất 10 ký tự và bấm **Tạo tài khoản**. Sau khi đăng xuất, dùng **Đăng nhập** với cùng thông tin.
2. **Người cho vay** làm tương tự nhưng chọn vai **Người cho vay**. Nếu chạy riêng với IT, dùng đúng hai ví Testnet do IT chuẩn bị ở mục 5. Mỗi ví chỉ liên kết với một tài khoản web trong cùng database. Để thử đăng ký từ đầu trên cổng `3050`, dùng cặp ví chưa liên kết trong tệp **Vi-moi-de-dang-ky-Testnet.txt** được cấp riêng. Tệp **Vi-thu-Stellar-Testnet.txt** chứa cặp đã gắn với tài khoản `tn-…` để vào nhanh.
3. Với mỗi tài khoản mới, chọn đúng ví trong Varial và mở **Ví Testnet → Kết nối ví Testnet**. Chọn **Connect/Allow** nếu tiện ích hỏi quyền, rồi xác nhận ký thông điệp. Quay lại web và kiểm tra có chữ **Đã xác minh ví**. Bước này xác minh địa chỉ, chưa chuyển tài sản.
4. **Người duyệt** lấy tài khoản từ IT. Tài khoản này được cấp bằng lệnh ở mục 4.

## 3. Chạy ca Xưởng in Mộc theo thứ tự

| Người thao tác | Bấm ở đâu | Dấu hiệu đã xong |
|---|---|---|
| Người vay | **Hồ sơ và chứng từ → Doanh nghiệp siêu nhỏ hoặc mới thành lập**. Đồng ý xử lý dữ liệu mẫu và bấm **Tạo hồ sơ mẫu**. Mở **Dùng chứng từ có sẵn để thử demo**, chọn rồi bấm **Thêm chứng từ mẫu** cho từng mục. Sau đó chọn **Gửi hồ sơ để duyệt**. | Hồ sơ **Xưởng in Mộc** hiển thị **Chờ duyệt**. |
| Người duyệt | **Hàng chờ duyệt hồ sơ → Xưởng in Mộc** có đúng tên đăng nhập người vay. Bấm **Xem mẫu** trên từng dòng. Chọn **Xác minh hồ sơ → Lưu kết quả duyệt**. Với bộ chứng từ mẫu, dùng số liệu sẵn của ca. | Hồ sơ chuyển sang **Đã xác minh**. |
| Người vay | Vào lại **Hồ sơ và chứng từ → Tải lại hồ sơ**, rồi mở **Kết quả tín nhiệm**. Xem hạng và phiên bản chứng thực. Nếu chưa có phiên bản khớp hồ sơ, bấm **Đồng bộ chứng thực** và đợi xác nhận. | Có dòng **Chứng thực tín nhiệm Stellar Testnet** cùng số phiên bản. |
| Người vay | **Khoản vay và trả nợ → Tạo yêu cầu vay**. Nhập `3000000`, chọn **3 tháng**, mục đích **Chi phí kinh doanh**. Bấm **Xem hạn mức và lịch trả → Lưu bản nháp**, xác nhận điều khoản rồi **Đăng yêu cầu**. | Khoản **3.000.000 TVND** hiện **Chờ cấp vốn**. |
| Người cho vay | Chọn ví của người cho vay trong Varial. Vào **Cấp vốn mẫu**, tải lại danh sách nếu cần. Chọn **Giữ chỗ**, xác nhận điều khoản, bấm **Ký ví cấp vốn vào Escrow** và duyệt trong tiện ích. | Khoản hiện **Đã khóa vốn trên Testnet**. |
| Người vay | Chuyển lại đúng ví người vay. Mở **Khoản vay và trả nợ → Tải lại yêu cầu vay → Ký ví nhận tiền giải ngân**, rồi xác nhận trong tiện ích. | Có trạng thái giải ngân và **Lịch trả gốc và lãi**. |
| Người vay | Bấm **Ký ví trả kỳ** theo thứ tự 1, 2, 3. Đợi Stellar xác nhận lần lượt rồi tải lại nếu cần. | Sau kỳ 3 hiện **Đã tất toán**. **Kết quả tín nhiệm** sẽ hiển thị phiên bản chứng thực mới khi Oracle đồng bộ xong. |

Bộ 5 chứng từ gồm đăng ký doanh nghiệp, sao kê tài khoản doanh nghiệp, chứng từ thanh toán đơn hàng, bảng giá vốn/chi phí/thuế và lịch thanh toán nhà cung cấp. Bản demo dùng chứng từ sẵn để đi đúng ca mẫu.

## 4. Dành cho IT — lấy code và chạy trên Windows

Cài **Git** và **Node.js 22 trở lên**, rồi chạy các lệnh sau trong PowerShell:

```powershell
git clone --branch feat/sample-onboarding-review https://github.com/phutrong0912/Stellar.git
cd Stellar
git status -sb
npm ci
npm run setup
npm run auth:create-reviewer -- testnet-reviewer
```

Lệnh cuối tạo tài khoản Người duyệt và in mật khẩu sinh ngẫu nhiên. `npm run setup` tạo `.env` và SQLite cục bộ. Nếu đã tải tệp `Stellar-Testnet.bundle` trước đó, bạn vẫn có thể clone từ tệp để chạy bản ngoại tuyến. Dùng link GitHub ở trên để lấy bản mới nhất.

- **Kiểm tra Web/API với dữ liệu mô phỏng:** chạy `npm run dev` rồi mở đường dẫn **Local** mà Vite in ra. Nếu muốn test kết nối ví ở chế độ này, dùng Varial Testnet và hai ví khác nhau. Chữ **Vốn mô phỏng** xác nhận luồng tiền chạy trong SQLite.
- **Chạy đúng kịch bản ký Escrow:** thiết lập Testnet ở mục 5 trước khi đăng ký và tạo khoản vay. Kiểm tra góc trên Web ghi **Vốn Testnet**. Nút **Ký ví cấp vốn vào Escrow** chỉ có ở chế độ này.

## 5. Dành cho IT — cấu hình Testnet độc lập

Nếu đội đã có deployment Testnet do mình quản lý, dùng các contract ID, bộ ký Registrar, Oracle và issuer của deployment đó theo bảng dưới. Nếu cần tự tạo tất cả từ đầu, chạy mục 5.1. Bản Web gửi ký qua Varial. Khóa đăng chứng thực của Oracle và khóa Registrar chỉ nằm ở API.

### 5.1. Tạo deployment Testnet mới

Cài Rust cùng [Stellar CLI 30.0.1](https://github.com/stellar/stellar-cli/releases/tag/v30.0.1). Chạy ở thư mục repo clone sạch. Các nhãn dưới dùng riêng cho lần demo này.

```powershell
rustup target add wasm32v1-none
stellar contract build --manifest-path contracts/Cargo.toml --out-dir ./storage/wasm

stellar keys generate p2p-demo-issuer --network testnet --fund
stellar keys generate p2p-demo-oracle --network testnet --fund
stellar keys generate p2p-demo-registrar --network testnet --fund
stellar keys generate p2p-demo-borrower --network testnet --fund
stellar keys generate p2p-demo-lender --network testnet --fund

$issuer = (stellar keys public-key p2p-demo-issuer).Trim()
$oracle = (stellar keys public-key p2p-demo-oracle).Trim()
$registrar = (stellar keys public-key p2p-demo-registrar).Trim()
$borrower = (stellar keys public-key p2p-demo-borrower).Trim()
$lender = (stellar keys public-key p2p-demo-lender).Trim()
$registrarHex = node -p "require('@stellar/stellar-sdk').Keypair.fromPublicKey(process.argv[1]).rawPublicKey().toString('hex')" $registrar
$tvnd = "TVND:$issuer"

$sac = (stellar contract asset deploy --quiet --no-cache --network testnet --asset $tvnd --source-account p2p-demo-issuer).Trim()
$registry = (stellar contract deploy --quiet --no-cache --network testnet --source-account p2p-demo-oracle --wasm ./storage/wasm/reputation.wasm --optimize=false -- --oracle $oracle).Trim()
$escrow = (stellar contract deploy --quiet --no-cache --network testnet --source-account p2p-demo-registrar --wasm ./storage/wasm/escrow.wasm --optimize=false -- --registrar $registrarHex --asset $sac --registry $registry).Trim()

stellar tx new change-trust --network testnet --source-account p2p-demo-borrower --line $tvnd
stellar tx new change-trust --network testnet --source-account p2p-demo-lender --line $tvnd
stellar tx new payment --network testnet --source-account p2p-demo-issuer --destination $borrower --asset $tvnd --amount 10000000000000
stellar tx new payment --network testnet --source-account p2p-demo-issuer --destination $lender --asset $tvnd --amount 100000000000000
```

Hai lệnh cuối cấp **1.000.000 TVND thử** cho ví người vay để trả lãi và **10.000.000 TVND thử** cho ví người cho vay. CLI dùng đơn vị nhỏ nhất của tài sản. `1 TVND = 10.000.000` đơn vị nhỏ nhất.

### 5.2. Cấu hình API rồi mở Web

Sửa các dòng tương ứng trong `.env` ở gốc repo. Nếu có dòng sẵn, cập nhật giá trị ở dòng đó.

| Biến | Giá trị |
|---|---|
| `SETTLEMENT_MODE` | `TESTNET` |
| `STELLAR_NETWORK` | `TESTNET` |
| `STELLAR_RPC_URL` | `https://soroban-testnet.stellar.org` |
| `TESTNET_TVND_ISSUER` | Địa chỉ `$issuer`. |
| `REPUTATION_CONTRACT_ID` | Địa chỉ hợp đồng `$registry`. |
| `ESCROW_CONTRACT_ID` | Địa chỉ hợp đồng `$escrow`. |
| `TESTNET_REPUTATION_ORACLE` | Khóa `S…` của `p2p-demo-oracle`. |
| `TESTNET_ESCROW_SIGNER` | Khóa `S…` của `p2p-demo-registrar`. |
| `REPUTATION_COMMITMENT_KEY` | Chuỗi 64 ký tự hex sinh mới. Giữ nguyên trong các lần chạy lại deployment. |
| `PORT` | `3052` nếu muốn tách khỏi các demo đang chạy. |
| `DATABASE_URL` | `file:./dev.db` trong bản clone riêng vừa tạo. |

Dùng các lệnh sau để chép từng giá trị bí mật vào đúng dòng `.env`. Chạy từng lệnh rồi dán vào dòng tương ứng trước khi chạy lệnh sau.

```powershell
stellar keys secret p2p-demo-oracle | Set-Clipboard
stellar keys secret p2p-demo-registrar | Set-Clipboard
node -p "require('node:crypto').randomBytes(32).toString('hex')" | Set-Clipboard
```

Chạy `npm run dev`, mở địa chỉ **Local** trong terminal và xem **Vốn Testnet** ở góc trên. Mở `/v1/config/stellar` qua chính cổng Web để kiểm tra `settlementMode` là `TESTNET` và hai contract ID có giá trị.

Nhập hai khóa của ví người dùng vào **tiện ích Varial**, lần lượt qua các lệnh sau. Sau đó đăng ký vai Người vay và Người cho vay trong web, kết nối đúng hai ví và đi lại mục 3 với tài khoản Người duyệt ở mục 4.

```powershell
stellar keys secret p2p-demo-borrower | Set-Clipboard
stellar keys secret p2p-demo-lender | Set-Clipboard
```

Giữ `.env`, khóa và database trên máy chạy thử. Chỉ gửi bundle và bản hướng dẫn cho người cần chạy code.

## 6. Kiểm tra khi bị kẹt

| Triệu chứng | Việc cần kiểm tra |
|---|---|
| Web báo chưa thấy Varial | Mở Chrome hoặc Edge có tiện ích, mở khóa ví và tải lại trang. Kiểm tra quyền cho tiện ích trên trang demo. |
| Ví bảo sai mạng hoặc sai địa chỉ | Mở **Settings → Network → Testnet**. So địa chỉ `G…` của ví đang chọn với **Ví Testnet → Xem địa chỉ đã liên kết** trên web. |
| Người cho vay chưa thấy khoản | Bên vay cần bấm **Đăng yêu cầu** sau khi lưu nháp. Bên cho vay chọn **Tải lại yêu cầu vay** và kiểm tra hai bên cùng mở đúng bản Testnet. |
| Không chuẩn bị được giao dịch | Kiểm tra XLM thử, TVND và trustline đúng issuer. Nếu vừa ký, tải lại để đối soát rồi mới thử ký lần nữa. |
| Không thấy nút ký ở khoản đã tạo | Khoản tạo trong chế độ mô phỏng thuộc chế độ đó. Mở bản **Vốn Testnet** rồi tạo yêu cầu mới. |
| Khoản đã trả đủ nhưng chưa hiện tất toán | Tải lại khoản vay để API đối soát. Kỳ cuối có biên nhận trên Stellar Explorer. |
| Prisma trên Windows báo tệp DLL bị khóa | Tắt phiên Dev đang chạy trong chính bản clone đó rồi chạy lại `npm run setup`. |

[Có thể đối chiếu với giao dịch tất toán của ca kiểm tra đã chạy](https://stellar.expert/explorer/testnet/tx/3b076b2dcc1ca4cdeac1bdb1305373617ae71058f95f86ade5d8aeb313deccf9).
