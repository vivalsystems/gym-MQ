# Hồ sơ quyết định kiến trúc (ADR)

Mỗi ADR ghi **một** quyết định thiết kế: bối cảnh, quyết định, các phương án đã cân nhắc, hệ quả, và truy vết tới mã nguồn và test. Mục đích: người đọc (hội đồng, sinh viên được hướng dẫn) hiểu **vì sao** hệ thống làm như vậy, không chỉ **làm gì**.

| Mã | Quyết định | Quy tắc | Trạng thái |
|---|---|---|---|
| [ADR-001](ADR-001-khoa-dong-theo-chu-the.md) | Khóa dòng theo chủ thể cho thao tác "kiểm tra rồi ghi" | BR-23 | Chấp nhận 21/12/2026 |
| [ADR-002](ADR-002-rang-buoc-o-csdl.md) | Đẩy quy tắc chống trùng xuống CSDL (UNIQUE, CHECK, cập nhật có điều kiện) | BR-08, BR-23 | Chấp nhận 21/12/2026 |
| [ADR-003](ADR-003-idempotency-key.md) | Khóa chống gửi lặp cho thu tiền và đăng ký gói | BR-24 | Chấp nhận 21/12/2026 |
| [ADR-004](ADR-004-pham-vi-du-lieu.md) | Phạm vi dữ liệu theo bản ghi (chống IDOR) | BR-21, BR-25 | Chấp nhận 21/12/2026 |
| [ADR-005](ADR-005-kiem-thu-tranh-chap-postgresql.md) | Kiểm thử tranh chấp trên PostgreSQL trong CI | BR-23, BR-24 | Chấp nhận 21/12/2026 |
| [ADR-006](ADR-006-tham-so-server-action.md) | Không tin tham số Server Action; phạm vi HLV cho buổi lớp | BR-25 | Chấp nhận 21/12/2026 |
| [ADR-007](ADR-007-chong-do-mat-khau.md) | Chống dò mật khẩu bằng nhật ký thao tác | BR-26 | Chấp nhận 21/12/2026 |
| [ADR-008](ADR-008-khoa-ngoai-kep-va-ban-chup-goi.md) | Khóa ngoại kép (đăng ký, hội viên) và bản chụp gói lúc bán | BR-01, BR-03, BR-04 | Chấp nhận 21/12/2026 |
| [ADR-009](ADR-009-chong-n-cong-1.md) | Chống truy vấn N+1 bằng test đếm câu truy vấn | — | Chấp nhận 21/12/2026 |
| [ADR-010](ADR-010-doi-hlv-day-thay.md) | Đổi HLV dạy thay: sửa buổi tại chỗ, lưu HLV ban đầu | BR-27 | Chấp nhận 21/12/2026 |
| [ADR-011](ADR-011-cong-hoi-vien-va-qr.md) | Cổng hội viên: tài khoản riêng, mã QR có hạn, tự đặt lớp | BR-28, BR-31, BR-32 | Chấp nhận 22/12/2026 |
| [ADR-012](ADR-012-bao-cao-giu-chan.md) | Báo cáo giữ chân: tính lúc xem, ngưỡng trong bảng tham số | BR-29 | Chấp nhận 23/12/2026 |
| [ADR-013](ADR-013-doanh-thu-chua-thuc-hien.md) | Doanh thu chưa thực hiện: tính lại từ dữ liệu gốc, không lưu bút toán phân bổ | BR-30 | Chấp nhận 23/12/2026 |
| [ADR-014](ADR-014-quy-mo-du-lieu-va-do-tai.md) | Quy mô dữ liệu: đo tải trong repo, số tham số SQL không tăng theo dữ liệu | — | Chấp nhận 23/12/2026 |
| [ADR-015](ADR-015-lich-pt-co-dinh-va-yeu-cau-lich.md) | Lịch PT cố định, yêu cầu lịch tập, trừ buổi khi vắng không báo trước | BR-33, BR-34, BR-35 | Chấp nhận 29/12/2026 |
| [ADR-016](ADR-016-dang-ky-truc-tuyen-va-thu-gia-dinh.md) | Đăng ký hội viên trực tuyến qua bảng chờ, phiếu thu giả định tách khỏi doanh thu | BR-36, BR-37 | Chấp nhận 29/12/2026 |
| [ADR-017](ADR-017-quyen-theo-goi-va-nhieu-goi.md) | Quyền theo từng gói (tập tự do, loại lớp), một đăng ký trực tuyến nhiều gói | BR-38, BR-36 | Chấp nhận 29/12/2026 |
| [ADR-018](ADR-018-lien-he-phong-gym.md) | Liên hệ phòng gym: tin theo loại việc, trả lời không đồng bộ, không chat trực tuyến | BR-39 | Chấp nhận 30/12/2026 |
| [ADR-019](ADR-019-danh-gia-buoi-tap.md) | Đánh giá buổi tập và người dạy: chỉ người đã tập, HLV không biết ai chấm | BR-40 | Chấp nhận 30/12/2026 |
| [ADR-020](ADR-020-khach-tiem-nang.md) | Khách tiềm năng: bảng riêng, một người phụ trách, lễ tân lập gói trong một transaction | BR-41 | Chấp nhận 30/12/2026 |

Mẫu một ADR: `Bối cảnh → Quyết định → Phương án đã cân nhắc → Hệ quả → Truy vết`. ADR đã chấp nhận không sửa nội dung; quyết định thay đổi thì viết ADR mới và ghi "Thay thế ADR-xxx".
