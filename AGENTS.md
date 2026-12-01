# Hướng dẫn làm việc trong repository

- Đọc [STELLAR.md](STELLAR.md) trước khi thay đổi thiết kế. Giữ nguyên tệp này. Ghi các điểm mâu thuẫn, giả định và quyết định được duyệt trong [phân tích](docs/PROJECT_ANALYSIS.md).
- Chủ dự án đã phê duyệt kế hoạch và cho phép triển khai P01. Theo dõi trạng thái tại TASKS.md. Dùng tiếng Việt trong tài liệu và tiếng Anh cho định danh kỹ thuật, API, bảng và mã nguồn.
- Dùng Stellar Testnet cho tích hợp và dữ liệu thử nghiệm phi cá nhân. Cấm giao dịch tài chính thật, thông tin định danh trên chuỗi và lưu giữ khóa ví của người dùng. Bí mật vận hành nằm trong hệ thống quản lý khóa, ngoài repository.
- Kiểm tra quyền và trạng thái tại cả API và contract. Dùng số nguyên đơn vị nhỏ nhất của tài sản, kiểm tra tràn, chống ghi nhận trùng và chỉ xác nhận dòng tiền sau khi đối soát ledger.
- Chấm điểm từ bằng chứng được xác minh và chính sách đã duyệt. Khi thiếu dữ liệu hoặc chính sách, trả về trạng thái tương ứng và chặn cấp hạn mức.
- Cập nhật đặc tả, ca kiểm thử liên quan và [TASKS.md](TASKS.md) cùng thay đổi. Chỉ đánh dấu hoàn tất khi có bằng chứng nghiệm thu trong [lộ trình](docs/IMPLEMENTATION_PLAN.md).
