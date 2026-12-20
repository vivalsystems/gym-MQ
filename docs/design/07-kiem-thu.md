---
ma_tai_lieu: GYM-TK-07
ten: Kịch bản và kết quả kiểm thử chức năng
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-07. Kiểm thử chức năng

Phương pháp: kiểm thử hộp đen end-to-end tự động bằng playwright-core điều khiển Google Chrome, chạy trên bản build production (`npm run build && npm start`) với dữ liệu mẫu vừa seed. Mã nguồn: `tests/e2e.mjs`, lệnh `npm run test:e2e`.

Môi trường lần chạy: Node.js 22, Next.js 16.5.3, SQLite, Chrome; ngày 20/12/2026. **Kết quả: 19/19 đạt.**

| Mã | Kịch bản | Quy tắc / UC | Kết quả mong đợi | KQ |
|---|---|---|---|---|
| TC01 | Đăng nhập sai mật khẩu | UC01, NFR-03 | Từ chối, báo "Sai tên đăng nhập hoặc mật khẩu" | Đạt |
| TC02 | Lễ tân thêm hội viên mới | UC02, FR-01.1 | Tạo hội viên, mã tự sinh HVxxxx, chuyển sang trang chi tiết | Đạt |
| TC03 | Thêm hội viên trùng số điện thoại | FR-01.1 | Báo dữ liệu bị trùng, không tạo bản ghi | Đạt |
| TC04 | Check-in hội viên chưa có gói | UC07, BR-07 | Từ chối, báo không có gói còn hiệu lực | Đạt |
| TC05 | Đăng ký gói với giảm giá 200.000/600.000 đ (33%) | UC04, BR-03 | Từ chối, báo giảm giá tối đa 20% | Đạt |
| TC06 | Đăng ký Gói 1 tháng, thu trước 300.000 đ | UC04, BR-01, BR-04, BR-12 | Tạo đăng ký + phiếu thu, còn nợ 300.000 đ, sinh hoa hồng sale | Đạt |
| TC07 | Lập phiếu thu 400.000 đ khi còn nợ 300.000 đ | UC05, BR-04 | Từ chối, báo vượt công nợ | Đạt |
| TC08 | Check-in hội viên còn nợ | UC07, BR-08 | Cho vào, hiển thị cảnh báo "Còn nợ 300.000 đ" | Đạt |
| TC09 | Check-in lần hai khi chưa check-out | BR-08 | Từ chối, báo đã check-in | Đạt |
| TC10 | Thu nốt 300.000 đ | UC05 | Còn nợ 0 đ | Đạt |
| TC11 | Lễ tân truy cập /payroll | Ma trận quyền GYM-TK-04 | Bị chuyển về dashboard kèm thông báo không có quyền | Đạt |
| TC12 | Kế toán hủy phiếu thu, nhập lý do | BR-04a | Phiếu chuyển "Đã hủy", hiển thị lý do, công nợ tăng lại 300.000 đ, hoa hồng sale bị gỡ | Đạt |
| TC13 | Kế toán tính bảng lương kỳ hiện tại | UC14, BR-15 | Tạo bảng lương DRAFT | Đạt |
| TC14 | HLV xác nhận buổi PT hoàn thành | UC10, BR-11 | Buổi chuyển DONE, tăng số buổi đã dùng, sinh hoa hồng PT | Đạt |
| TC15 | HLV truy cập /reports | Ma trận quyền | Bị chặn | Đạt |
| TC16 | HLV xem hoa hồng | FR-08.3 | Chỉ thấy hoa hồng của chính mình | Đạt |
| TC17 | Quản lý duyệt bảng lương | UC14, BR-16 | Trạng thái "Đã duyệt" | Đạt |
| TC18 | Kế toán tính lại bảng lương đã duyệt | BR-16 | Từ chối, báo bảng lương đã duyệt | Đạt |
| TC19 | Hủy phiếu thu có hoa hồng thuộc kỳ lương đã duyệt | BR-04a | Từ chối, báo kỳ lương đã duyệt | Đạt |

Kiểm tra bổ sung: `npm run build` không lỗi kiểu (TypeScript strict), `eslint` không cảnh báo; 17 trang chính tải mã 200, không lỗi JavaScript phía trình duyệt; cài mới từ repo (`git clone` → `npm install` → `npm run setup` → `npm run build`) thành công.

Ảnh chụp màn hình các chức năng: thư mục `screenshots/` đi kèm bộ tài liệu (SC01–SC19).
