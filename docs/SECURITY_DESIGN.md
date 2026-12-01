# Thiết kế bảo mật và quyền riêng tư

## Danh tính và quyền

- Đăng nhập web bằng thử thách chữ ký Stellar dạng XDR theo mẫu SEP-10 cần xác thực ở P03–P04. Server tạo nonce ngẫu nhiên, domain/origin, network, account và hạn ngắn, ký challenge theo giao thức, kiểm đúng template và quyền signer hiện hành theo loại tài khoản được hỗ trợ, rồi consume atomically. Không dùng challenge để chuyển tài sản. Kiểm thử tương thích Freighter, tài khoản multisig cần quyết định hỗ trợ rõ.
- Cookie phiên `Secure, HttpOnly, SameSite`, rotation và thu hồi khi đăng xuất/đổi quyền. Kiểm tra CSRF trên request thay đổi, origin/CORS theo danh sách, rate limit cho đăng nhập, tải tài liệu và submit. Xác thực mạnh cho nhân sự, quyền theo vai trò và hồ sơ được giao. Cấm tự duyệt hồ sơ của mình. Quyền UI chỉ hỗ trợ điều hướng. Quyền API và chữ ký contract luôn được kiểm riêng.
- Tách reviewer, operator, Oracle, signer, deployer và quản trị registry đa chữ ký. Oracle chỉ xuất bản hoặc thu hồi chứng thực. Người dùng ký trong ví. Không đưa seed, private key, mã truy cập hay dữ liệu KYC vào log, CI hoặc client bundle. Dùng KMS/HSM tương thích Stellar, audit ký, giới hạn service identity và diễn tập luân chuyển.
- Escrow ghim asset/registry, không có quyền admin chuyển quỹ. Kiểm tra bytecode và contract ID đã deploy, issuer/trustline và cơ chế freeze/clawback nếu áp dụng, ký đúng domain mạng. Hạn chế ký các XDR có điều khoản hoặc phí thay đổi. Nếu mất ví, quy trình phục hồi tài khoản UI không thay quyền với khoản đang chạy. Rebind chứng thực cần chính sách riêng.

## Dữ liệu

| Loại | Nơi xử lý và quyền |
| --- | --- |
| CCCD, selfie, số điện thoại, địa chỉ, chi tiết thu nhập, chứng từ và mục đích | Off-chain. Mã hóa trên đường truyền và khi lưu, tách KMS, quyền đọc theo hồ sơ. Upload có URL một lần, giới hạn kích thước, kiểm định dạng thật và cách ly trước scan. |
| Kết quả và lý do đánh giá đầy đủ | Off-chain, chủ thể và reviewer có thẩm quyền. Cấp/thu hồi đồng ý theo nguồn và mục đích, chặn xử lý mới sau thu hồi theo chính sách. |
| Khoản vay, địa chỉ ví thử, điều khoản tối thiểu và cam kết tín nhiệm | On-chain theo whitelist và D02. Dấu vết ví và hash vẫn có thể liên kết danh tính. Salt bí mật chống dò và kiểm soát truy cập dữ liệu đối chiếu. |
| Log vận hành và audit | Off-chain. Dùng ID tương quan, kết quả và thời gian, không ghi tài liệu, payload ký hoặc token phiên. Kho audit có quyền ghi nối tiếp, quyền đọc riêng. |

Định nghĩa retention, hạn xóa bản sao/backup, cơ sở lưu nghĩa vụ và quy trình sửa sai, cung cấp dữ liệu, khiếu nại, thu hồi chứng thực trước khi xử lý người dùng thật. Dùng hồ sơ thử nghiệm không định danh. On-chain có thể công bố bản sửa hoặc thu hồi; lịch sử đã ghi vẫn có thể được đọc. Chuẩn bị kịch bản bằng chứng giả, Oracle lộ khóa, sai projection hoặc trustline bị chặn. Cô lập signer và dừng chuẩn bị giao dịch mới ở API khi sự cố; các quy tắc escrow đã deploy vẫn có hiệu lực trên chain. Phục hồi theo runbook, kiểm ledger trước khi mở lại.

## Xác minh pháp lý trước khi sử dụng thật

Nghị định 94/2025/NĐ-CP là căn cứ xem xét hồ sơ Sandbox cho P2P và chấm điểm tín dụng. Đội pháp lý cần rà soát phạm vi được chấp thuận, đối tượng và địa bàn, đồng tiền pháp lý của hợp đồng, tài sản thanh toán, yêu cầu CIC/giới hạn dư nợ, pháp nhân, AML/KYC, lãi/phí, xử lý khiếu nại và thu hồi nợ. Cần đánh giá Anchor, chuyển đổi ngoại tệ, Pool và quỹ dự phòng riêng trước mọi cam kết. Mô hình Testnet không xác lập việc dự án đã được cấp phép. [Nghị định 94/2025/NĐ-CP](https://chinhphu.vn/?docid=213519&pageid=27160).

Cần thẩm định phạm vi xử lý dữ liệu tín dụng, chia sẻ với trường/điện/nước, dữ liệu sinh trắc, bên xử lý, chuyển dữ liệu qua biên giới, thời hạn lưu/xóa và trách nhiệm thông báo sự cố. Việc công khai score hoặc tình trạng nợ gắn với ví cần đánh giá riêng khả năng tái nhận dạng, sửa sai và khiếu nại. [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160&typegroupid=3).
