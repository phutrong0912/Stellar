# Tiến độ dự án

Theo dõi tiến độ thực tế của dự án tại đây. Xem phụ thuộc và tiêu chí nghiệm thu tại [lộ trình triển khai](docs/IMPLEMENTATION_PLAN.md), kịch bản kiểm thử tại [kế hoạch kiểm thử](docs/TESTING_PLAN.md) và các quyết định thiết kế (bao gồm **D12** — tối ưu cho nhóm Fintech và máy Windows không cần Docker) tại [phân tích dự án](docs/PROJECT_ANALYSIS.md).

## Thiết kế

- [x] Đọc đặc tả nguồn [STELLAR.md](STELLAR.md), ghi nhận mâu thuẫn và quyết định mở.
- [x] Soạn và tinh gọn bộ tài liệu thiết kế phù hợp nhóm Fintech & lập trình viên mới trên Windows (không Docker).
- [ ] Chủ dự án rà soát và chốt các tham số chính sách nghiệp vụ (trọng số điểm, ngưỡng hạn mức, lãi suất mẫu, grace period) ở P02–P04.

## Triển khai

- [x] P01 Khởi tạo workspace Windows-friendly (`npm` workspaces, `apps/web`, `apps/api`, `packages/shared`, `contracts/`), SQLite + Prisma, script setup/smoke và CI. Xem bằng chứng nghiệm thu bên dưới.
- [ ] P02 Schema 12 bảng Prisma, API nền tảng và module công thức tài chính + Credit Scoring trong `packages/shared`.
- [ ] P03 Đăng nhập ví Freighter Testnet, phân quyền, consent, KYC thử nghiệm và hàng chờ Reviewer duyệt chứng từ.
- [x] P04 Triển khai registry tín nhiệm và Escrow v3 lên Stellar Testnet. Oracle đăng chứng thực theo ví và cập nhật từ lịch sử trả nợ. Ca thử riêng đối soát đủ ba kỳ và chứng thực chuyển từ phiên bản 1 lên 4.
- [ ] P05 Luồng vay, cấp vốn, giải ngân, trả nợ, hoàn vốn và worker đối soát ledger.
- [ ] P06 Hoàn thiện giao diện tiếng Việt, kiểm thử E2E trên Stellar Testnet và tài liệu thuyết trình/demo.

> **Nguyên tắc cập nhật:** Chỉ đánh dấu `[x]` khi mã nguồn tồn tại trong repository và đã chạy kiểm thử đạt yêu cầu kèm bằng chứng cụ thể bên dưới.

## Phần hồ sơ mẫu của P02–P03

- Lưu hồ sơ và chứng từ mẫu trong SQLite. Người nộp gửi, xem lý do yêu cầu bổ sung, thêm/thay chứng từ và gửi lại từ giao diện Web.
- Có hàng chờ người duyệt cục bộ, kết quả xác minh hoặc không hợp lệ, lịch sử thao tác và kiểm tra phiên bản khi cập nhật.
- Kết quả duyệt hồ sơ mẫu chưa tự kích hoạt chấm điểm hay cấp hạn mức. KYC thật, tải tệp thật và đăng nhập Freighter thuộc phần triển khai sau.

## Phần mô phỏng khoản vay của P02

- Đã thêm mô phỏng Web và công thức chung cho DTI, hạn mức tham chiếu theo khả năng trả và theo hạng mẫu, lịch trả góp tVND theo dư nợ giảm dần.
- Kiểm thử đối chiếu ca người hưởng lương, hộ kinh doanh, freelancer, hạng và giới hạn, hồ sơ thiếu thu nhập, ngày cuối tháng và chênh lệch làm tròn kỳ cuối.
- Đã cập nhật cửa sổ 3–6 tháng liên tục, chi phí và nợ theo kỳ hạn. Hạn mức và số tiền vay làm tròn xuống hàng nghìn tVND.
- Đã thêm bảng chấm điểm chi tiết theo PDF trên ca mẫu. Chờ Fintech xác nhận cách tính tỷ lệ xác minh nguồn thu trước khi nối chấm điểm vào hồ sơ và dùng để duyệt vay.

## Đăng yêu cầu và giữ chỗ mẫu

- Lưu bản nháp, xác nhận điều khoản, đăng và hủy yêu cầu bằng phiên mẫu. API kiểm tra hạng, hạn mức và giới hạn một yêu cầu đã đăng theo định danh mẫu.
- Có danh sách xem và giữ chỗ với thời hạn 72 giờ/30 phút. Kiểm thử cạnh tranh giữ chỗ, hết hạn, gửi lại và chống tự giữ chỗ theo định danh.
- Đã thêm khóa đủ vốn và hoàn vốn mô phỏng trên SQLite. Chỉ phiên đang giữ chỗ được khóa vốn. Nếu người vay hủy hoặc hết 24 giờ, khoản vay chờ hoàn toàn bộ về số dư mô phỏng của người cấp vốn. Giải ngân, ký ví, chuyển tài sản và đối soát thuộc luồng sau.

## Giao diện mô phỏng của P06

- Trang demo có điều hướng đến hồ sơ, điểm tín nhiệm, hạn mức và yêu cầu vay. Mục cấp vốn mở sau xác minh hồ sơ mẫu. Mỗi trạng thái hồ sơ có hướng dẫn thao tác tiếp theo.
- Kiểm tra bản build với API và SQLite tạm qua hai phiên, từ nộp hồ sơ, bổ sung chứng từ, xác minh đến đăng vay, giữ chỗ, khóa và hoàn vốn mẫu. Kiểm tra bố cục Chromium ở 320, 390 và 1440 px và chỉ báo focus khi dùng Tab. Xem [lộ trình](docs/IMPLEMENTATION_PLAN.md) để phân biệt phạm vi nghiệm thu của P06.

## Tài khoản và quyền trên luồng mẫu

- Người vay và người cho vay tự đăng ký. Người duyệt được cấp bằng lệnh nội bộ. Hồ sơ, yêu cầu vay và số dư mô phỏng thuộc tài khoản. API kiểm tra vai và quyền sở hữu ở các thao tác.
- Kiểm thử tích hợp chạy với SQLite mới và kiểm tra từ chối khi thiếu phiên, sai vai, phiên đã thu hồi hoặc hết hạn. Chromium đã chạy qua ba tài khoản, bổ sung chứng từ, xác minh, đăng nhập lại, giữ chỗ, khóa và hoàn vốn.

## Luồng vay mẫu theo ba nhóm

- Sau đăng nhập, người vay xác minh ví Testnet bằng chữ ký SEP-53. Người vay chọn nhóm, thêm chứng từ, xem kết quả và tính hạn mức trước khi đăng yêu cầu trực tiếp từ hồ sơ đã xác minh.
- Ca Xưởng in Mộc đi từ 5 chứng từ đến điểm 89/100, hạng A và hạn mức tham chiếu 7.940.000 tVND cho ba tháng. Kiểm thử tích hợp bao gồm ba nhóm hồ sơ, sai chữ ký, dùng lại nonce, thiếu chứng từ và vượt hạn mức.

## Bằng chứng cấp vốn và giải ngân trên Stellar Testnet

- Đã triển khai hợp đồng Escrow và SAC TVND trên Testnet. Người cho vay giữ chỗ và ký XDR khóa 3.000.000 TVND. Người vay dùng ví riêng ký nhận. API đối soát hai giao dịch và ghi trạng thái giải ngân. Số dư ví người cho vay giảm đúng gốc ở bước khóa, ví người vay tăng đúng gốc sau bước nhận.
- Kiểm thử hợp đồng kiểm tra chữ ký của ví, chứng thực hết hạn hoặc sai điều khoản, ghi nhận trùng, giải ngân, hủy và hoàn vốn đúng ví. Chế độ mô phỏng vẫn qua kiểm thử tích hợp.

## Bằng chứng trả góp và tất toán trên Stellar Testnet

- Hợp đồng `p2p-escrow-v2` cố định danh sách gốc và lãi. Người vay ký lần lượt từng kỳ. Khi Stellar xác nhận kỳ cuối, hai bên thấy đã tất toán và giới hạn khoản đang mở được giải phóng.
- Khoản Xưởng in Mộc đã trả 3 kỳ trên Testnet, tổng 3.060.199 TVND gồm 3.000.000 gốc và 60.199 lãi. Đã đối chiếu đủ ba biên nhận, số dư hai ví và trạng thái `SETTLED`.
- Kiểm thử hợp đồng gồm từ chối trả sai kỳ, trả trùng, chữ ký sai quyền, chuyển không đủ số dư, sai lịch gốc và tất toán sau khi trả đủ.
- Theo mục 3.3.1 của báo cáo Fintech, màn hình tạo yêu cầu vay lấy lịch sử hoàn trả từ các khoản Testnet đã đối soát tất toán của người vay. Ca Xưởng in Mộc hiển thị đủ ba thời điểm trả, ba biên nhận và biểu mẫu cho yêu cầu tiếp theo.
- Hồ sơ, báo giá và điều kiện khoản vay mới dùng điểm tính lại theo lịch sử kỳ trả đã đối soát. Kiểm thử ca đã trả bù đúng quy tắc giữ kỳ trễ trong mẫu số. Chứng nhận SBT còn theo lộ trình.
- Điểm tính lại cả khi có kỳ đang quá hạn. Kiểm tra mốc qua ngày theo giờ Việt Nam, ngày quá hạn 30 và 31, chặn yêu cầu vay mới và phục hồi điểm khắc phục sau khi trả bù.
- Hàng chờ người duyệt thể hiện `DEFAULT_REVIEW` từ ngày quá hạn thứ 91. Người duyệt có dữ liệu dư nợ, lịch sử trả và tình trạng đối soát để thẩm định.
- Người duyệt gửi kết quả thẩm định và quản lý rủi ro xác nhận `DEFAULTED` sau đối soát. Quyết định lưu tác nhân, thời điểm, lý do và dư gốc.
- Quỹ dự phòng mô phỏng duyệt từng khoản đã xác nhận vỡ nợ, phân bổ theo đợt tháng và lưu số dư, lịch sử chi trong SQLite. Kiểm tra mốc chốt tháng giờ Việt Nam, phân bổ thiếu quỹ và chống chi trùng.
- Màn hình thẩm định ghi nhận tỷ lệ xác minh nguồn thu từng tháng. Báo giá lưu hạn mức riêng theo kỳ hạn, dùng số liệu đã xác minh và hỗ trợ tải lại kết quả đã tính.
- Khoản đã khóa vốn được kiểm tra hạn mức theo điều khoản đã ký. Hạn mức giảm dưới tiền vay chặn giải ngân và chuyển chờ hoàn toàn bộ vốn.
- Người cho vay có thể nhả lượt giữ chỗ trước khi khóa vốn. Mỗi định danh có một lượt cho mỗi yêu cầu vay, kể cả khi đã hủy hoặc hết hạn.
- Mô phỏng trả trước một phần theo thứ tự Fintech, tính lãi ngoài kỳ theo Actual/365 và lưu lịch ban đầu cùng các lịch đã tính lại. Thanh toán từng phần trên Stellar còn theo lộ trình.
- Cơ cấu nợ mô phỏng yêu cầu người vay, người đã cấp vốn và quản lý rủi ro xác nhận. Lịch mới áp dụng sau xác nhận thứ ba, lịch trước cơ cấu và lịch sử quá hạn vẫn lưu.
- Bản thử Xưởng in Mộc hiển thị nội dung của năm chứng từ giả lập. Giao diện theo vai trò tách hàng chờ, hồ sơ, tín nhiệm, khoản vay và các nghiệp vụ liên quan.
- Hồ sơ bản thử hỗ trợ tệp PDF, PNG và JPEG theo loại bắt buộc hoặc theo tên người nộp đặt. Tệp lưu mã hóa và tải lại qua quyền chủ hồ sơ hoặc người duyệt.

- Bản trình diễn có ảnh tĩnh vật theo từng khu vực, giao diện khoản vay theo trạng thái và ba màu kèm nhãn cho quyết định duyệt. Tách điểm tín nhiệm mẫu và hạn mức thành hai chế độ, đưa kết quả lên trước nhóm dữ liệu đầu vào mở rộng.

- Danh sách chứng từ trong bản thử tách mục bắt buộc, bổ sung và bản thay thế. Mỗi dòng hiển thị trạng thái, loại tệp và thao tác xem hoặc tải; chỉ mở một chứng từ mẫu tại một thời điểm.

## Worker đối soát nền và triển khai Testnet mới

- Đã bổ sung `reconcileAll()` trong `apps/api/src/testnetLoanEscrow.ts` và worker đối soát chạy nền `apps/api/src/reconcileWorker.ts` (chu kỳ `RECONCILE_INTERVAL_MS`, mặc định 15.000 ms, chống chạy chồng chéo, tự phục hồi sau lỗi RPC và dừng an toàn khi tắt API).
- Kiểm thử `apps/api/test/reconcileWorker.test.ts` xác nhận chống chồng chéo, phục hồi sau timeout RPC và dừng sạch; toàn bộ `npm run lint`, `npm test` (18/18 `packages/shared`, 9/9 `apps/api`), `npm run build` và `cargo test` (11/11) đều đạt.
- Đã biên dịch lại `reputation.wasm` (5.869 bytes) và `escrow.wasm` (10.620 bytes) bằng `stellar 30.0.1`, triển khai SAC `TVND` (`CDGQYAF6TFKJMLKZXHTBT4AVCHYPRIGBC5RH26WZOHK36Q7XVRHJ6PZZ`), `reputation` (`CCY4V5YFJ7R2TYVFHXHK6ZFTZ2MUF3VAYZZNFIFCBBFFKVXWJCDAWK7V`) và `escrow` v3 (`CBLOX53BZQRDZJLW3TOMJS7PJYMB4JPMTRFG3UFJ2PONKW233AEFYJDK`) trên Stellar Testnet; `npm run smoke` xác nhận `asset=TVND`, `db=true`, `rpc=true` tại ledger `6195486`.
- Đã chạy trọn ca E2E **Xưởng in Mộc** (`3.000.000 TVND / 3 tháng`, tổng trả `3.060.199 TVND`) trên deployment mới: `FUND` (`5,64s`, `0.5897648 XLM`, tx `f3e5e889…`), `DISBURSE` (`5,12s`, `0.0038010 XLM`, tx `4796f0dd…`), trả đủ 3 kỳ (`2,56s`, `2,83s`, `2,54s`; phí `0.0064–0.0090 XLM`, tx tất toán `8a8223989cc8f6022a0aab05fa0b6b3d70e04fe54f38276a97f41ebe1b192276`), chứng thực SBT chuyển từ phiên bản `1` lên `4`. Xem bảng đối chiếu đầy đủ tại [LUONG_HOAT_DONG_VA_KICH_BAN_DEMO.md](docs/LUONG_HOAT_DONG_VA_KICH_BAN_DEMO.md).
- Đã chạy bổ sung thêm 2 ca thực tế trên cùng deployment Testnet: **Ca 2** (`tn-cancel-52769`, `2.000.000 TVND` — khóa vốn `4,24s` tx `4ce7ad03…` rồi hủy & hoàn vốn 100% trong `2,04s` phí `0.0010005 XLM`, tx `0742cdc0…`) và **Ca 3** (`tn-unpaid-52769`, `1.500.000 TVND` — khóa `2,68s` tx `0cf8788c…`, giải ngân `3,76s` tx `e45c7907…`, trả kỳ 1 `2,21s` tx `e84d7e43…` rồi dừng không trả kỳ 2–3, xác nhận chặn vay chồng `HTTP 409`).

## Bằng chứng P01

- [x] `npm install` và `npm run setup` tạo `.env`, thư mục `storage/documents`, generate Prisma Client và đồng bộ SQLite `apps/api/prisma/dev.db` thành công.
- [x] `npm run db:validate`, `npm run lint`, `npm test` (6 test `packages/shared`, 3 test `apps/api` gồm chặn mạng `PUBLIC` và trả HTTP 503 khi DB lỗi) và `npm run build` đạt.
- [x] `npm run dev` + `npm run smoke` xác nhận Web (3000), API (3001), SQLite (`db=true`) và Stellar Testnet RPC (`rpc=true`, ledger `6023615`) hoạt động thực tế.
- [x] `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` (2/2 test đạt) và `stellar contract build` xuất ra `reputation.wasm` (450 bytes) và `escrow.wasm` (446 bytes) với hàm `version`.
- [ ] Chạy workflow `.github/workflows/ci.yml` trên GitHub Actions sau khi push lên remote.

## Tổng quan và thao tác ký của P06

- Thêm Tổng quan mặc định theo bốn vai trò, dùng trạng thái hồ sơ và khoản vay từ API hiện có. Hiển thị chế độ vốn ngay trên từng khoản.
- Ví Testnet hiển thị số dư XLM và trustline TVND theo nhà phát hành. Hộp xem giao dịch hiển thị số tiền, địa chỉ nhận, phí XLM tối đa và hạn ký. Theo dõi đối soát và xem biên nhận trong khoản vay.
- Xem bằng chứng kiểm tra frontend tại [lộ trình P06](docs/IMPLEMENTATION_PLAN.md#kiểm-tra-tổng-quan-và-xem-giao-dịch).

## Cài đặt SQLite lần đầu

- Mở rộng bước chuẩn bị tệp SQLite trước `db push` để xử lý lỗi schema engine khi chạy trên Linux. Tệp đã tồn tại được giữ nguyên ở bước chuẩn bị.
- Kiểm thử hiện có tạo thành công cơ sở SQLite mới với đường dẫn chứa khoảng trắng và ký tự `&`. Xem [bằng chứng nghiệm thu](docs/IMPLEMENTATION_PLAN.md#kiểm-tra-cài-đặt-sqlite-lần-đầu).

- P06 bổ sung làm mới Tổng quan, hồ sơ, hàng chờ duyệt và danh sách khoản vay khi quay lại tab. Frontend tự kiểm tra giao dịch đang chờ đối soát và hiển thị kết quả theo từng khoản.
