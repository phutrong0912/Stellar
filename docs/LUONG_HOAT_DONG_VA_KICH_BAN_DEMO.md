# Luồng hoạt động hệ thống & Kịch bản Demo Stellar P2P Lending

Tài liệu này tổng hợp **kiến trúc vận hành**, **luồng nghiệp vụ đầu cuối (End-to-End)** và **kịch bản trình diễn đi thi / bảo vệ đồ án** cho nền tảng **Stellar P2P Micro Lending dựa trên điểm tín nhiệm On-chain (Stellar Testnet & Soroban)**.

> Xem thêm hướng dẫn thao tác chi tiết ví Varial và lệnh deploy Testnet tại [HUONG_DAN_DEMO_TESTNET.md](HUONG_DAN_DEMO_TESTNET.md), phân tích quyết định thiết kế tại [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md) và đặc tả gốc tại [STELLAR.md](../STELLAR.md).

---

## 1. Tổng quan kiến trúc Hybrid & Non-custodial

Hệ thống tách biệt dữ liệu nhạy cảm ngoài chuỗi (**Off-chain**) với bằng chứng tín nhiệm và dòng tiền trên chuỗi (**On-chain**):

```mermaid
flowchart LR
  subgraph Client["Trình duyệt (React + Ví Varial / Freighter)"]
    B["Người vay (BORROWER)"]
    L["Người cho vay (LENDER)"]
    R["Người duyệt / Quản lý rủi ro"]
  end

  subgraph OffChain["Off-chain Backend (Express + SQLite + AES-256-GCM)"]
    API["REST API (/v1/*)"]
    SC["Lõi Fintech & Chấm điểm (packages/shared)"]
    DB["SQLite (dev.db) + Chứng từ mã hóa"]
    WK["Worker đối soát nền (RECONCILE_INTERVAL_MS)"]
    OR["Oracle & Registrar Signer"]
  end

  subgraph OnChain["On-chain Stellar Testnet (Soroban)"]
    SBT["Reputation Registry (SBT phi chuyển nhượng)"]
    ESC["Soroban Escrow v3"]
    SAC["Tài sản thử nghiệm SAC TVND"]
  end

  B -->|"Ký SEP-53, nộp chứng từ, ký nhận & trả nợ"| API
  L -->|"Ký SEP-53, giữ chỗ, ký cấp vốn XDR"| API
  R -->|"Thẩm định, duyệt nợ xấu, Quỹ dự phòng"| API
  API --> SC
  API --> DB
  API --> OR
  OR -->|"Xuất bản / cập nhật SBT"| SBT
  B & L -->|"Ký giao dịch XDR trực tiếp trên ví"| ESC
  ESC <-->|"Kiểm tra chéo chứng thực SBT"| SBT
  ESC <-->|"Khóa / giải ngân / trả nợ / hoàn vốn"| SAC
  WK -->|"Đối soát định kỳ từ Stellar RPC"| ESC
```

**3 nguyên tắc cốt lõi:**
1. **Non-custodial (Không lưu ký):** Người vay và người cho vay tự giữ khóa riêng tư trên ví **Varial (Freighter)**. Nền tảng không lưu khóa ví người dùng và không thể tự rút tiền khỏi ví hay Escrow.
2. **Hybrid Privacy:** Hồ sơ định danh, chứng từ (`PDF`/`PNG`/`JPEG`) và điểm thành phần được mã hóa **AES-256-GCM** lưu off-chain. Trên Stellar Testnet chỉ ghi **mã cam kết có khóa (commitment hash)**, hạng, hạn mức, thời hạn và lịch sử dòng tiền Escrow.
3. **Chính xác tài chính:** Toàn bộ số tiền dùng số nguyên đơn vị nhỏ nhất (`1 TVND = 10.000.000` stroops trên chuỗi; `tVND` nguyên ngoài chuỗi), chỉ xác nhận chuyển trạng thái dòng tiền sau khi đối soát từ Stellar Ledger.

---

## 2. Phân quyền 4 vai trò trên giao diện

| Vai trò (`role`) | Cách tạo tài khoản | Các màn hình làm việc chính |
| --- | --- | --- |
| **Người vay (`BORROWER`)** | Tự đăng ký trên web (`Đăng ký → Người vay`) | `Ví Testnet`, `Hồ sơ và chứng từ`, `Kết quả tín nhiệm`, `Khoản vay và trả nợ`, `Cơ cấu nợ`, `Tình huống tính thử` |
| **Người cho vay (`LENDER`)** | Tự đăng ký trên web (`Đăng ký → Người cho vay`) | `Cấp vốn mẫu`, `Cơ cấu nợ`, `Ví Testnet` |
| **Người duyệt (`REVIEWER`)** | Cấp nội bộ: `npm run auth:create-reviewer -- <username>` | `Hàng chờ duyệt hồ sơ`, `Xem xét nợ xấu` |
| **Quản lý rủi ro (`RISK_MANAGER`)** | Cấp nội bộ: `npm run auth:create-reviewer -- <username> RISK_MANAGER` | `Xem xét nợ xấu`, `Quỹ dự phòng`, `Cơ cấu nợ` |

Tất cả vai trò đều truy cập được trang **Trạng thái kỹ thuật** (`#ky-thuat` ở chân trang) để xem tình trạng SQLite, số block **Stellar Testnet Ledger**, tài sản `TVND`/`USDC` và liên kết mở trực tiếp 2 hợp đồng **SBT Reputation** và **Soroban Escrow** trên Stellar Expert.

---

## 3. Luồng hoạt động chi tiết (End-to-End)

### Bước 1 — Đăng ký tài khoản & Liên kết ví Testnet
1. Người vay / Người cho vay tạo tài khoản bằng `username` (3–32 ký tự) và `password` (≥ 10 ký tự).
2. Vào **Ví Testnet → Kết nối ví Testnet**: API sinh chuỗi thử thách dùng một lần (`POST /v1/wallet/challenge`), người dùng ký bằng ví Varial theo chuẩn **SEP-53**, API xác minh chữ ký (`POST /v1/wallet/verify`) và gắn địa chỉ `G…` với tài khoản. Bước này không tốn phí và không chuyển tài sản.

### Bước 2 — Nộp hồ sơ & Chứng từ dòng tiền
1. Người vay vào **Hồ sơ và chứng từ**, chọn một trong 3 phân khúc:
   - Người hưởng lương (`salary-worker`)
   - Hộ / cá nhân kinh doanh hoặc lao động tự do (`small-business` / `independent-worker`)
   - Doanh nghiệp siêu nhỏ / mới thành lập (`new-enterprise` — ca chuẩn **Xưởng in Mộc**)
2. Xác nhận đồng ý xử lý dữ liệu (`consent`), đính kèm chứng từ mẫu hoặc tải lên tệp thật (`PDF`/`PNG`/`JPEG`, tối đa 5 MB, mã hóa AES-256-GCM), sau đó bấm **Gửi hồ sơ để duyệt** (`SUBMITTED`).

### Bước 3 — Thẩm định, Chấm điểm & Xuất bản SBT On-chain
1. **Người duyệt (`REVIEWER`)** mở **Hàng chờ duyệt hồ sơ**, xem nội dung từng chứng từ và đối chiếu số liệu thu–chi trong cửa sổ **3–6 tháng liên tiếp đã kết thúc** (tỷ lệ xác minh nguồn thu phải đạt **≥ 80%**).
2. Người duyệt chọn một trong 3 quyết định:
   - **Xác minh (`VERIFY`):** Hồ sơ chuyển `VERIFIED`.
   - **Yêu cầu bổ sung (`REQUEST_INFO`):** Trả về `NEEDS_INFO` kèm lý do; người vay thêm/thay chứng từ và gửi lại (bản cũ được đánh dấu `SUPERSEDED` để lưu vết).
   - **Từ chối (`REJECT`):** Chặn cấp hạn mức.
3. Ngay khi hồ sơ được xác minh, hệ thống chấm điểm từ bộ công thức Fintech trong `packages/shared` (14 tiêu chí, thang 100 điểm → Hạng **A**: ≥ 80, **B**: 65–79, **C**: 50–64, **D**: < 50 không đề xuất vay).
4. Ở chế độ `SETTLEMENT_MODE=TESTNET`, **Oracle** ký xuất bản chứng thực **SBT phiên bản 1** (phi chuyển nhượng) lên hợp đồng `reputation` registry. Nếu cần đồng bộ lại, người vay bấm **Kết quả tín nhiệm → Đồng bộ chứng thực**.

### Bước 4 — Tính hạn mức & Đăng yêu cầu vay
1. Người vay mở **Khoản vay và trả nợ**, chọn số tiền (tối thiểu `500.000`, làm tròn xuống hàng nghìn) và kỳ hạn (Hạng A: tối đa 10 triệu / 1–6 tháng / 12%/năm; Hạng B: 5 triệu / 1–3 tháng / 15%/năm; Hạng C: 2 triệu / 1–3 tháng / 18%/năm).
2. Hệ thống tính mức trả tối đa theo công thức thận trọng (min giữa trung bình & trung vị thu nhập; max giữa trung bình & trung vị chi phí; nợ cao nhất trong kỳ hạn) và xuất **lịch trả góp dư nợ giảm dần**.
3. Người vay bấm **Lưu bản nháp → Xác nhận điều khoản → Đăng yêu cầu** (`OPEN_FOR_FUNDING`, thời hạn chờ vốn **72 giờ**, mỗi người vay chỉ có 1 khoản đang mở).

### Bước 5 — Giữ chỗ, Khóa vốn Soroban Escrow & Giải ngân
1. **Người cho vay (`LENDER`)** mở danh sách yêu cầu vay → chọn **Giữ chỗ** (`RESERVED`, hiệu lực **30 phút** trong phạm vi 72 giờ chờ vốn; mỗi tài khoản có 1 lượt giữ cho mỗi yêu cầu; có thể hủy giữ chỗ trước khi khóa vốn).
2. Xác nhận điều khoản và bấm **Ký ví cấp vốn vào Escrow**:
   - API chuẩn bị giao dịch XDR và kiểm tra lại hạn mức hiện hành.
   - Người cho vay ký XDR trên Varial; hợp đồng **Soroban Escrow v3** tự động gọi chéo sang **Reputation Registry** để xác nhận SBT còn hiệu lực rồi khóa toàn bộ tiền gốc `TVND` vào địa chỉ hợp đồng (`FUNDED`).
3. **Người vay (`BORROWER`)** có **24 giờ** kể từ lúc khóa vốn để bấm **Ký ví nhận tiền giải ngân** (`accept`):
   - Hợp đồng kiểm tra lại SBT lần thứ 2 và giải phóng tiền gốc `TVND` sang ví người vay (`DISBURSED`).
   - Nếu người vay hủy hoặc quá 24 giờ không ký nhận (hoặc hạn mức bị giảm dưới số tiền vay), khoản chuyển sang `REFUND_PENDING` và người cho vay nhận lại 100% vốn gốc qua thao tác hoàn vốn (`REFUNDED`).

### Bước 6 — Trả góp từng kỳ, Tất toán & Cập nhật SBT
1. Sau giải ngân, màn hình hiển thị **Lịch trả gốc và lãi** đã chốt cố định trên Escrow.
2. Người vay bấm **Ký ví trả kỳ** lần lượt từng kỳ (1 → N) trên Varial.
3. Khi Stellar Testnet xác nhận giao dịch (đối soát trực tiếp hoặc qua **worker đối soát nền** chạy mỗi 15 giây):
   - Biên nhận giao dịch (**Stellar Explorer**) được gắn vào từng kỳ.
   - Khi trả xong kỳ cuối, khoản chuyển `SETTLED`, giải phóng giới hạn 1 khoản đang mở.
   - Hệ thống tự tính lại điểm từ lịch sử trả nợ thực tế và **Oracle cập nhật phiên bản SBT mới** lên chuỗi.

### Nhánh quản trị rủi ro & Mô phỏng mở rộng
- **Quá hạn:** Từ `00:00` ngày sau hạn (giờ VN), điểm tình trạng nợ về `0`, điểm khắc phục giảm theo mốc 1–30 ngày (`2/5`) và 31+ ngày (`0/5`), đồng thời chặn đăng khoản vay mới cho tới khi trả bù.
- **Hàng chờ nợ xấu (ngày 91+):** Khoản quá hạn từ ngày thứ 91 vào hàng chờ `DEFAULT_REVIEW`. **Người duyệt** gửi kết quả thẩm định, sau đó **Quản lý rủi ro (`RISK_MANAGER`)** xác nhận `DEFAULTED` sau khi đối soát ledger.
- **Quỹ dự phòng mô phỏng:** Số dư mẫu `10.000.000 tVND` trong SQLite; Quản lý rủi ro duyệt hỗ trợ tối đa **30% dư gốc** cho khoản `DEFAULTED` và chốt chi theo đợt tháng (phân bổ theo tỷ lệ nếu thiếu quỹ).
- **Trả trước một phần (Actual/365) & Cơ cấu nợ 3 bên:** Chạy mô phỏng off-chain trên SQLite, lưu lịch gốc và từng phiên bản lịch mới; đề xuất cơ cấu (`DEFER` / `EXTEND` / `REDISTRIBUTE`) chỉ áp dụng sau khi đủ 3 bên (`BORROWER`, `LENDER`, `RISK_MANAGER`) xác nhận.

---

## 4. Chuẩn bị môi trường trước khi Demo

### 4.1. Khởi chạy dự án tại máy demo
```bash
npm run setup        # Tạo .env, generate Prisma Client, đồng bộ SQLite dev.db
npm run dev          # Chạy Web (http://127.0.0.1:3000) và API (http://127.0.0.1:3001)
npm run smoke        # Kiểm tra nhanh Web + API + SQLite + Stellar Testnet RPC
```

Kiểm tra nhanh trước khi trình diễn:
- Góc trên giao diện hiển thị badge xanh lá **Vốn Testnet** (nếu `.env` đặt `SETTLEMENT_MODE=TESTNET`) hoặc **Vốn mô phỏng** (`SETTLEMENT_MODE=MOCK`).
- Mở **Trạng thái kỹ thuật** (`#ky-thuat`) xác nhận: `Cơ sở dữ liệu: Kết nối tốt`, `Stellar Testnet: Ledger #…`, tài sản `TVND (7 số lẻ)` và hiện đủ 2 liên kết hợp đồng **SBT Reputation** & **Soroban Escrow**.

### 4.2. Chuẩn bị tài khoản & 3 cửa sổ trình duyệt
Tạo sẵn 2 tài khoản nhân viên (nếu chưa có trong `dev.db`):
```bash
npm run auth:create-reviewer -- demo-reviewer
npm run auth:create-reviewer -- demo-risk-manager RISK_MANAGER
```

Mở sẵn **3 cửa sổ trình duyệt tách biệt** để không phải đăng xuất/đổi ví liên tục trước mặt giám khảo:
1. **Cửa sổ 1 (Chrome Profile 1 — Người vay):** Cài tiện ích **Varial Wallet**, bật mạng **Testnet**, import khóa bí mật của `p2p-demo-borrower` (lấy bằng `stellar keys secret p2p-demo-borrower`). Ví thử đã có XLM trả phí và `1.000.000 TVND` trả lãi.
2. **Cửa sổ 2 (Cửa sổ ẩn danh — Nhân viên):** Đăng nhập sẵn `demo-reviewer` (có thể mở thêm 1 tab `demo-risk-manager` để trình bày **Quỹ dự phòng**).
3. **Cửa sổ 3 (Chrome Profile 2 — Người cho vay):** Cài tiện ích **Varial Wallet**, bật **Testnet**, import khóa bí mật của `p2p-demo-lender` (lấy bằng `stellar keys secret p2p-demo-lender`). Ví thử đã có XLM và `10.000.000 TVND` để cấp vốn.

---

## 5. Kịch bản Demo đi thi (5–7 phút — Ca chuẩn "Xưởng in Mộc")

**Bối cảnh ca mẫu:** *Xưởng in Mộc* (nhóm Doanh nghiệp siêu nhỏ / mới thành lập) vay **3.000.000 TVND trong 3 tháng** để chi phí kinh doanh.

| Mốc thời gian | Bước & Cửa sổ | Thao tác trên màn hình | Thông điệp chính cần nhấn mạnh |
| --- | --- | --- | --- |
| **0:00 – 0:30** | **1. Mở đầu & Kiến trúc** (*Cửa sổ 1*) | Chỉ vào màn hình đăng nhập (dải tin cậy *Non-custodial* & *Hybrid*), badge **Vốn Testnet** và trang **Trạng thái kỹ thuật**. | Nền tảng không giữ khóa/tiền của người dùng; chứng từ lưu mã hóa off-chain, chỉ ghi chứng thực SBT & Escrow lên Stellar Testnet. |
| **0:30 – 1:30** | **2. Liên kết ví & Nộp hồ sơ** (*Cửa sổ 1*) | Đăng nhập/đăng ký Người vay → **Ví Testnet → Kết nối ví Testnet** (ký SEP-53) → **Hồ sơ và chứng từ** → tạo ca **Xưởng in Mộc** → thêm đủ 5 chứng từ mẫu (hoặc upload 1 file PDF/ảnh thử) → **Gửi hồ sơ để duyệt**. | Xác minh quyền sở hữu ví không tốn phí; bộ 5 chứng từ dòng tiền được mã hóa AES-256-GCM. |
| **1:30 – 2:30** | **3. Thẩm định & Xuất bản SBT** (*Cửa sổ 2*) | Mở **Hàng chờ duyệt hồ sơ → Xưởng in Mộc** → bấm **Xem mẫu** 1–2 chứng từ cho giám khảo thấy bảng thu–chi → chọn **Xác minh hồ sơ → Lưu kết quả duyệt**. | Nhấn mạnh chuẩn Fintech: cửa sổ 3–6 tháng, tỷ lệ xác minh nguồn thu ≥ 80%, công thức thận trọng chống thổi phồng thu nhập. |
| **2:30 – 3:30** | **4. Xem SBT & Đăng yêu cầu vay** (*Cửa sổ 1*) | Vào **Kết quả tín nhiệm** (chỉ điểm, **Hạng A** và link **Chứng thực tín nhiệm Stellar Testnet** phiên bản 1) → **Khoản vay và trả nợ** → nhập `3000000`, `3 tháng`, *Chi phí kinh doanh* → **Xem hạn mức và lịch trả → Lưu bản nháp → Đăng yêu cầu**. | Oracle ký xuất bản SBT phi chuyển nhượng lên chuỗi; lịch trả góp dư nợ giảm dần minh bạch trước khi hai bên ký. |
| **3:30 – 5:00** | **5. Khóa vốn Escrow & Giải ngân** (*Cửa sổ 3 → 1*) | *Cửa sổ 3 (Lender):* **Cấp vốn** → **Giữ chỗ** → xác nhận điều khoản → **Ký ví cấp vốn vào Escrow** (duyệt trên Varial).<br>*Cửa sổ 1 (Borrower):* tải lại → **Ký ví nhận tiền giải ngân** (duyệt trên Varial). | `escrow` v3 kiểm tra chéo (cross-contract) lên `reputation` registry ở cả 2 bước khóa vốn và giải ngân. Giao dịch xác nhận sau ~3–5 giây, có link **Stellar Explorer**. |
| **5:00 – 6:30** | **6. Trả góp, nâng SBT & Quản trị rủi ro** (*Cửa sổ 1 & 2*) | Bấm **Ký ví trả kỳ** (1 → 3) → trạng thái chuyển **Đã tất toán** → mở lại **Kết quả tín nhiệm** thấy phiên bản SBT tăng lên.<br>Lướt nhanh **Tình huống tính thử** (đổi hạng A/C, ca quá hạn) và tab **Quỹ dự phòng** (`demo-risk-manager`). | Lịch sử trả nợ thật trên chuỗi tự cập nhật điểm & SBT; hệ thống có đầy đủ cơ chế phòng vệ rủi ro (quá hạn 30/91 ngày, Quỹ dự phòng 30% dư gốc, trả trước Actual/365, cơ cấu nợ 3 bên). |

---

## 6. Bộ câu hỏi giám khảo hay hỏi (Q&A)

1. **Dữ liệu cá nhân, sao kê ngân hàng có bị lộ lên Blockchain không?**
   - *Trả lời:* Không. Toàn bộ chứng từ gốc và thông tin cá nhân được mã hóa **AES-256-GCM** lưu off-chain. Trên Stellar Testnet chỉ có mã cam kết (commitment hash), hạng tín nhiệm, hạn mức và thời hạn trong SBT Registry.
2. **Nếu người vay không nhận tiền giải ngân hoặc bùng nợ thì xử lý ra sao?**
   - *Trả lời:* Người vay có 24 giờ để ký nhận; quá hạn, người cho vay tự kích hoạt `refund` trên Escrow để thu hồi 100% vốn gốc. Khi trả trễ, hệ thống trừ điểm theo mốc 1–30 ngày và 31+ ngày, chặn vay mới; quá hạn 91+ ngày chuyển thẩm định `DEFAULT_REVIEW` → Quản lý rủi ro xác nhận `DEFAULTED` → xét hỗ trợ tối đa 30% dư gốc từ Quỹ dự phòng.
3. **Tại sao chọn Stellar & Soroban mà không dùng Ethereum hay các chain khác?**
   - *Trả lời:* Vay vi mô (500.000 – 10.000.000 VNĐ) đòi hỏi phí giao dịch cực thấp và xác nhận nhanh (~3–5 giây). Stellar hỗ trợ sẵn **SAC (Stellar Asset Contract)** cho tài sản định danh và hệ sinh thái **Anchor (SEP-24)** để mở rộng nạp/rút VNĐ sau MVP.
4. **Nền tảng có giữ tiền hay khóa ví người dùng không?**
   - *Trả lời:* Không (Non-custodial). Người dùng ký trực tiếp từng lệnh trên ví Varial; tiền khoản vay được khóa trong Smart Contract Escrow chứ không đi qua ví của đội vận hành.
5. **Phần nào đang chạy thật trên chuỗi, phần nào đang mô phỏng và lộ trình mở rộng ra sao?**
   - *Trả lời:* Khóa vốn, giải ngân, trả nguyên từng kỳ, tất toán, hoàn vốn và SBT Registry chạy **thật trên Stellar Testnet**. Trả trước một phần (Actual/365), cơ cấu nợ 3 bên và Quỹ dự phòng đang mô phỏng trên SQLite theo công thức Fintech. Giai đoạn sau MVP sẽ mở rộng sang **Lending Pool đa người cho vay** và kết nối **Anchor (SEP-10/SEP-24)** trong khuôn khổ Sandbox Nghị định 94/2025/NĐ-CP.

---

## 7. Checklist xử lý nhanh sự cố trên sân khấu

- **Varial báo sai mạng / sai ví:** Kiểm tra `Settings → Network → Testnet` trong Varial và đối chiếu địa chỉ `G…` với mục **Ví Testnet → Xem địa chỉ đã liên kết**.
- **Không thấy nút ký Escrow:** Kiểm tra góc trên Web phải hiện **Vốn Testnet** (khoản tạo ở chế độ `MOCK` không có nút ký chuỗi).
- **Trạng thái chưa cập nhật ngay sau khi ký:** Chờ ~5–15 giây để worker đối soát nền tự đồng bộ hoặc bấm **Tải lại yêu cầu vay**.
- **Phương án dự phòng khi mất mạng / Wi-Fi hội trường yếu:** Chuẩn bị sẵn video quay màn hình chạy trọn 6 bước (~2 phút) và 1 tab Stellar Expert mở sẵn giao dịch tất toán đã chạy trước.

---

## 8. Bằng chứng chạy thật & Số đo thực tế trên Stellar Testnet (Ca Xưởng in Mộc)

Đã chạy trọn ca **Xưởng in Mộc** (`3.000.000 TVND / 3 tháng`, tổng trả `3.060.199 TVND` = `3.000.000` gốc + `60.199` lãi) trên deployment mới (`reputation`: `CCY4V5YFJ7R2TYVFHXHK6ZFTZ2MUF3VAYZZNFIFCBBFFKVXWJCDAWK7V`, `escrow` v3: `CBLOX53BZQRDZJLW3TOMJS7PJYMB4JPMTRFG3UFJ2PONKW233AEFYJDK`):

| Bước giao dịch | Thời gian xác nhận | Phí mạng thực tế | Ledger | Liên kết đối chiếu (Stellar Expert Testnet) |
| --- | --- | --- | --- | --- |
| **1. Khóa vốn (`FUND`, 3.000.000 TVND)** | `5,64 giây` | `0.5897648 XLM` *(gồm khởi tạo storage hợp đồng)* | `6212559` | [f3e5e889…fade97c33e](https://stellar.expert/explorer/testnet/tx/f3e5e889eead26e72a74396bde18a3b987af9d82060ba979751d95fade97c33e) |
| **2. Giải ngân (`DISBURSE`, 3.000.000 TVND)** | `5,12 giây` | `0.0038010 XLM` | `6212571` | [4796f0dd…511814c7](https://stellar.expert/explorer/testnet/tx/4796f0ddd90f476c79ffb4d3b6ba7f21443ed111f4e040a1bbcb0cce511814c7) |
| **3. Trả kỳ 1 (`1.020.066 TVND`)** | `2,56 giây` | `0.0090037 XLM` | `6212579` | [165732cb…169f0ec59](https://stellar.expert/explorer/testnet/tx/165732cb5589a663abf52c6c158e9902d56af3ed04cd47dfaffda33169f0ec59) |
| **4. Trả kỳ 2 (`1.020.066 TVND`)** | `2,83 giây` | `0.0090071 XLM` | `6212581` | [4bb79d3b…23a7a3db](https://stellar.expert/explorer/testnet/tx/4bb79d3b6f9ff0dd34396d508cd00d3bc4520cd0f12406d193a1e37d23a7a3db) |
| **5. Trả kỳ 3 & Tất toán (`1.020.067 TVND`)** | `2,54 giây` | `0.0063886 XLM` | `6212582` | [8a822398…1b192276](https://stellar.expert/explorer/testnet/tx/8a8223989cc8f6022a0aab05fa0b6b3d70e04fe54f38276a97f41ebe1b192276) |

- **Cập nhật SBT tự động:** Chứng thực tín nhiệm trên [Reputation Registry](https://stellar.expert/explorer/testnet/contract/CCY4V5YFJ7R2TYVFHXHK6ZFTZ2MUF3VAYZZNFIFCBBFFKVXWJCDAWK7V) chuyển từ **phiên bản 1** (sau duyệt hồ sơ) lên **phiên bản 4** (sau khi đối soát đủ 3 kỳ trả nợ).
- **Tổng thời gian xác nhận trung bình (Ca 1):** ~`3,7 giây/giao dịch`; **phí giải ngân và trả nợ:** `0,0038 – 0,0090 XLM/giao dịch` (đáp ứng yêu cầu N02 cho vay vi mô).

### 8.2. Ca 2 — Khóa vốn rồi Người vay hủy nhận & Hoàn vốn 100% (`tn-cancel-52769`)
- **Phân khúc:** Người hưởng lương (`salary-worker`) · Khoản vay `2.000.000 TVND / 2 tháng` · Ví: `GAMWO3NTOXI4OHPMVOSZFJQKUBISUSNJ2Q6TXIQSGYE4OZYHJ4DDF654`
- **Mục đích chứng minh:** Khi vốn đã khóa trong Soroban Escrow nhưng người vay không nhận (hủy hoặc hết hạn 24 giờ), hợp đồng hoàn đủ 100% vốn gốc về đúng ví Người cho vay mà không qua trung gian.

| Bước giao dịch | Thời gian xác nhận | Phí mạng thực tế | Ledger | Liên kết đối chiếu (Stellar Expert Testnet) |
| --- | --- | --- | --- | --- |
| **1. Khóa vốn (`FUND`, 2.000.000 TVND)** | `4,24 giây` | `0.4993280 XLM` *(khởi tạo storage)* | `6214583` | [4ce7ad03…a52bb910](https://stellar.expert/explorer/testnet/tx/4ce7ad03c0c7e1d8b9b7490dd7c05887bb4283a1464886bdd26fb4a8a52bb910) |
| **2. Hủy & Hoàn vốn (`CANCEL/REFUND`, 2.000.000 TVND)** | `2,04 giây` | `0.0010005 XLM` | `6214584` | [0742cdc0…6fbc9b0f3](https://stellar.expert/explorer/testnet/tx/0742cdc05e70d4daeb15236aa3492cec8d07ee1e126430796b586426fbc9b0f3) |

### 8.3. Ca 3 — Giải ngân, trả 1/3 kỳ rồi dừng không trả nợ (`tn-unpaid-52769`)
- **Phân khúc:** Hộ kinh doanh (`small-business`) · Khoản vay `1.500.000 TVND / 3 tháng` · Ví: `GBMQADLLJG3JLMJZHELFAXHVIVGNWRXH6TPXBSB7V4DMRAICTHNXAF3N`
- **Mục đích chứng minh:** Dòng tiền giải ngân & trả kỳ 1 minh bạch trên chuỗi; khi người vay dừng không trả kỳ 2 & 3, khoản giữ nguyên trạng thái `DISBURSED`, **API chặn ngay yêu cầu vay thứ 2 (`HTTP 409`)**, và khi quá hạn sẽ tự kích hoạt quy trình trừ điểm (mốc ngày 30/31) → hàng chờ nợ xấu ngày 91+ (`DEFAULT_REVIEW` → `DEFAULTED`) → Quỹ dự phòng hỗ trợ tối đa 30% dư gốc.

| Bước giao dịch | Thời gian xác nhận | Phí mạng thực tế | Ledger | Liên kết đối chiếu (Stellar Expert Testnet) |
| --- | --- | --- | --- | --- |
| **1. Khóa vốn (`FUND`, 1.500.000 TVND)** | `2,68 giây` | `0.5539051 XLM` *(khởi tạo storage)* | `6214587` | [0cf8788c…3dfd570d](https://stellar.expert/explorer/testnet/tx/0cf8788c9ab7b5d2cc8ee5da4fb6ccc50a9f2808f563f4c44e3900923dfd570d) |
| **2. Giải ngân (`DISBURSE`, 1.500.000 TVND)** | `3,76 giây` | `0.0037490 XLM` | `6214589` | [e45c7907…baa6ff44](https://stellar.expert/explorer/testnet/tx/e45c79072062d2f46a3d5ad1c32e0b93e6a59605f4227d596f8ec39dbaa6ff44) |
| **3. Trả kỳ 1 (`510.033 TVND` = 495.033 gốc + 15.000 lãi)** | `2,21 giây` | `0.0088477 XLM` | `6214590` | [e84d7e43…e0452eee](https://stellar.expert/explorer/testnet/tx/e84d7e43f05aa74aa45481251882272413daaf797f70bdb1426ba72ee0452eee) |
| **4. Kỳ 2 & Kỳ 3 (Chưa trả)** | — | — | — | Khoản giữ `DISBURSED`; thử tạo khoản mới bị chặn `HTTP 409` |

> **Tài khoản đăng nhập xem nhanh cả 3 ca trên bản local (mật khẩu chung `TestnetDemo2026!`):** `tn-moc-01708` (đã tất toán đủ 3/3 kỳ, SBT v4), `tn-cancel-52769` (hủy & hoàn vốn 100%), `tn-unpaid-52769` (đang nợ 2/3 kỳ), `tn-lender-01708` (người cho vay của cả 3 ca).
