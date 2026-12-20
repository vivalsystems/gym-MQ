---
ma_tai_lieu: GYM-MP-03
ten: Nhật ký mẫu mô phỏng một ngày làm việc 20/12/2026
ngay_chay: 20/12/2026
---

# GYM-MP-03. Nhật ký mô phỏng một ngày tại phòng gym (20/12/2026)

Ứng dụng: http://localhost:3000. Giờ ghi theo kịch bản GYM-MP-01; dữ liệu ghi vào CSDL theo giờ máy lúc chạy.

## 1. Tổng hợp

| Kết quả | Số bước |
|---|---:|
| OK | 42 |
| Từ chối đúng quy tắc / phân quyền | 9 |
| Bỏ qua (thiếu dữ liệu phù hợp) | 1 |
| Lỗi | 0 |

## 2. Dòng thời gian

| Giờ | Người dùng | Thao tác | Kết quả | Chi tiết | Ảnh |
|---|---|---|---|---|---|
| 05:45 | Trần Thị Lan (Lễ tân ca sáng) | Đăng nhập, mở ca, xem Tổng quan | OK | Doanh thu thực thu tháng đến đầu ca: 36.145.000 đồng | `01-letan-tong-quan.png` |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0090 Dương Bảo Yến | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0019 Phạm Đức Dũng | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0052 Bùi Kim Quỳnh | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0027 Đỗ Minh Long | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0015 Đỗ Quốc Phúc | OK | ⚠️ Gói còn 5 ngày là hết hạn |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0047 Vũ Hữu Sơn | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0025 Võ Văn Bình | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0016 Phạm Thị Yến | OK | Mời vào |  |
| 06:00-07:30 | Trần Thị Lan (Lễ tân ca sáng) | Tổng hợp check-in sáng | OK | 8 lượt vào, 0 lượt bị từ chối | `02-letan-check-in-sang.png` |
| 06:40 | Trần Thị Lan (Lễ tân ca sáng) | Check-in HV0078 Bùi Văn Sơn | TỪ CHỐI ĐÚNG | ⛔ Bùi Văn Sơn không có gói tập còn hiệu lực. Vui lòng gia hạn. |  |
| 06:40 | Trần Thị Lan (Lễ tân ca sáng) | Gia hạn Gói 1 tháng cho HV0078, thu đủ 600.000 đồng tiền mặt, sale Bùi Thanh Tùng | OK | Đăng ký DK000143 | `03-letan-gia-han.png` |
| 06:40 | Trần Thị Lan (Lễ tân ca sáng) | Check-in lại HV0078 sau gia hạn | OK | Mời vào |  |
| 07:10 | Trần Thị Lan (Lễ tân ca sáng) | Tạo hội viên mới HV0091 (SĐT 0970936086) | OK |  |  |
| 07:10 | Trần Thị Lan (Lễ tân ca sáng) | Đăng ký Gói 3 tháng 1.600.000 đồng, thu trước 1.000.000 đồng chuyển khoản | OK | Còn nợ 600.000 đồng; DK000144 | `04-letan-dang-ky-moi.png` |
| 07:10 | Trần Thị Lan (Lễ tân ca sáng) | Check-in hội viên mới HV0091 | OK | ✅ Mời vào: Ngô Thị Mô Phỏng (HV0091); ⚠️ Còn nợ 600.000 đ |  |
| 07:45 | Trần Thị Lan (Lễ tân ca sáng) | Check-out hội viên tập sáng ra về | OK | 8/8 lượt check-out; Đang có mặt (15) | `05-letan-check-out.png` |
| 08:00 | Hoàng Đức Mạnh (Huấn luyện viên) | Xem lịch PT của mình | OK | 5 buổi đang chờ xác nhận | `06-hlv-lich-pt.png` |
| 09:00 | Hoàng Đức Mạnh (Huấn luyện viên) | Xác nhận hoàn thành buổi PT | OK | 21/12/2026 · 09:00 (60′) · Nguyễn Thanh My → sinh hoa hồng PT |  |
| 09:05 | Hoàng Đức Mạnh (Huấn luyện viên) | Thử mở /reports (ngoài quyền) | TỪ CHỐI ĐÚNG | Bị chặn, quay về Tổng quan |  |
| 09:30 | Trần Thị Lan (Lễ tân ca sáng) | Đặt chỗ Yoga – 21/12/2026 06:00 cho HV0091 | OK | 7/20 chỗ | `07-letan-dat-cho-lop.png` |
| 10:00 | Trần Thị Lan (Lễ tân ca sáng) | Xếp lịch PT DK000098 lúc 18:00 21/12/2026 | TỪ CHỐI ĐÚNG | HLV đã có lịch trùng thời gian |  |
| 10:00 | Trần Thị Lan (Lễ tân ca sáng) | Xếp lịch PT DK000098 lúc 19:00 21/12/2026 | TỪ CHỐI ĐÚNG | HLV đã có lịch trùng thời gian |  |
| 10:00 | Trần Thị Lan (Lễ tân ca sáng) | Xếp lịch PT DK000098 lúc 20:00 21/12/2026 | OK | Đã xếp lịch PT | `08-letan-xep-lich-pt.png` |
| 10:05 | Trần Thị Lan (Lễ tân ca sáng) | Thử mở /payroll (ngoài quyền) | TỪ CHỐI ĐÚNG | Bị chặn, quay về Tổng quan |  |
| 10:30 | Lê Minh Châu (Kế toán) | Xem phiếu thu ngày 20/12/2026 | OK | 4 phiếu | `09-ketoan-phieu-thu.png` |
| 11:00 | Lê Minh Châu (Kế toán) | Chấm công Trần Thị Lan 05:45-14:00 | OK |  |  |
| 11:00 | Lê Minh Châu (Kế toán) | Chấm công Hoàng Đức Mạnh 08:12-17:00 | OK | Đi muộn, tính vào giảm thưởng chuyên cần | `10-ketoan-cham-cong.png` |
| 11:05 | Lê Minh Châu (Kế toán) | Thử mở /checkin (ngoài quyền) | TỪ CHỐI ĐÚNG | Bị chặn, quay về Tổng quan |  |
| 14:00 | Phạm Thu Hà (Lễ tân ca chiều) | Đăng nhập nhận ca | OK |  |  |
| 14:00 | Phạm Thu Hà (Lễ tân ca chiều) | Lọc hội viên sắp hết hạn để gọi nhắc gia hạn | OK | 11 hội viên | `11-letan2-sap-het-han.png` |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0060 Nguyễn Thành Dũng | OK | ⚠️ Còn nợ 1.350.000 đ |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0084 Nguyễn Thị Hạnh | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0068 Đặng Văn Nam | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0058 Nguyễn Bảo My | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0065 Bùi Mai Hạnh | TỪ CHỐI ĐÚNG | ⛔ Bùi Mai Hạnh đã check-in lúc trước và chưa check-out |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0085 Huỳnh Thu Vy | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0076 Đỗ Thu Uyên | OK | ⚠️ Còn nợ 760.000 đ |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0087 Đặng Bảo Chi | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0048 Phan Minh Khoa | TỪ CHỐI ĐÚNG | ⛔ Phan Minh Khoa đã check-in lúc trước và chưa check-out |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0061 Hoàng Ngọc Yến | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0011 Hồ Thành Tuấn | OK | ⚠️ Còn nợ 800.000 đ |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Check-in HV0089 Phạm Thu Anh | OK | Mời vào |  |
| 17:00-20:30 | Phạm Thu Hà (Lễ tân ca chiều) | Tổng hợp check-in tối | OK | 10 lượt vào, 2 lượt bị từ chối | `12-letan2-check-in-toi.png` |
| 18:15 | Phạm Thu Hà (Lễ tân ca chiều) | Nhập nhầm thu 700.000 đồng cho HV0091 | TỪ CHỐI ĐÚNG | Số tiền vượt công nợ còn lại (600.000 đ) |  |
| 18:15 | Phạm Thu Hà (Lễ tân ca chiều) | Thu nốt 600.000 đồng tiền mặt | OK | Còn nợ 0 đ | `13-letan2-thu-no.png` |
| 18:30 | Phạm Thu Hà (Lễ tân ca chiều) | Thu công nợ DK000120 Đỗ Thu Uyên | OK | 760.000 đồng |  |
| 19:30 | Phạm Thu Hà (Lễ tân ca chiều) | Điểm danh lớp | BỎ QUA | Buổi đã đặt (Yoga – 21/12/2026 06:00) chưa diễn ra hôm nay; HLV/lễ tân điểm danh vào ngày đó |  |
| 21:00 | Nguyễn Văn Quang (Quản lý) | Đối chiếu doanh thu Tổng quan với tiền đã thu trong ngày | OK | Đầu ngày 36.145.000 đồng, cuối ngày 39.105.000 đồng, tăng 2.960.000 đồng; kịch bản đã thu 2.960.000 đồng | `14-quan-ly-tong-quan.png` |
| 21:00 | Nguyễn Văn Quang (Quản lý) | Xem Báo cáo doanh thu | OK |  | `15-quan-ly-bao-cao.png` |
| 21:00 | Nguyễn Văn Quang (Quản lý) | Rà soát công nợ còn lại | OK | 18 khoản |  |
| 21:30 | Lê Minh Châu (Kế toán) | Chốt sổ thu ngày 20/12/2026 | OK | 6 phiếu, tổng thu 4.560.000 đồng | `16-ketoan-chot-so.png` |
