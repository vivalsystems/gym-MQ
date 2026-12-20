---
ma_tai_lieu: GYM-MP-01
ten: Persona người dùng và kịch bản một ngày làm việc tại phòng gym
phien_ban: 1.0
ngay: 20/12/2026
lien_quan: GYM-TK-02 (use case), GYM-TK-05 (quy tắc nghiệp vụ), GYM-MP-02 (script mô phỏng)
---

# GYM-MP-01. Persona người dùng và kịch bản một ngày làm việc

## 1. Phòng gym điển hình được mô phỏng

Các con số dưới đây là **giả định mô phỏng** cho một phòng gym quy mô nhỏ ở đô thị, khớp với dữ liệu mẫu (`npm run db:seed`), không phải số liệu thống kê ngành.

| Thông số | Giả định | Nguồn trong app |
|---|---|---|
| Tên phòng tập | Vival Fitness | Tham số `GYM_NAME` |
| Giờ mở cửa | 05:30 – 21:30, 7 ngày/tuần | Kịch bản |
| Ca lễ tân | Ca sáng 05:45 – 14:00, ca chiều 14:00 – 22:00 | Kịch bản |
| Giờ cao điểm | 06:00 – 07:30 và 17:00 – 20:30 | Kịch bản |
| Nhân sự | 1 quản lý, 2 lễ tân, 1 kế toán, 3 HLV, 2 sale | Seed |
| Hội viên | Khoảng 90 hồ sơ, khoảng 80 đang có gói hiệu lực | Seed |
| Sản phẩm | Gói 1/3/6/12 tháng, gói PT theo buổi, 5 loại lớp nhóm | Seed |

## 2. Persona người dùng trực tiếp (có tài khoản)

### P1. Trần Thị Lan – Lễ tân ca sáng (`letan`)
- **Bối cảnh:** 24 tuổi, làm lễ tân 1 năm, thao tác nhanh trên máy tính quầy, không rành kế toán.
- **Mục tiêu:** khách vào cửa không phải chờ; không thu sai tiền; không bỏ sót khách hết hạn.
- **Việc hằng ngày:** mở ca; check-in giờ cao điểm sáng; xử lý khách hết hạn (gia hạn tại quầy); tiếp khách vãng lai, tạo hồ sơ, đăng ký gói, thu tiền; đặt chỗ lớp; xếp lịch PT theo yêu cầu hội viên.
- **Chức năng dùng:** Check-in, Hội viên, Đăng ký gói, Phiếu thu, Lịch lớp, Lịch PT.
- **Không được làm:** bảng lương, chấm công, báo cáo, tham số, hủy phiếu thu.
- **Điểm đau:** giờ cao điểm đông, nhập nhầm số tiền; khách đòi khung giờ PT mà HLV đã kín lịch.

### P2. Phạm Thu Hà – Lễ tân ca chiều (`letan2`)
- **Bối cảnh:** 27 tuổi, phụ trách ca đông nhất trong ngày, kiêm nhắc gia hạn và thu công nợ.
- **Mục tiêu:** check-in nhanh giờ tan tầm; thu hết công nợ khi hội viên đến tập; gọi nhắc hội viên sắp hết hạn.
- **Việc hằng ngày:** nhận ca; lọc hội viên sắp hết hạn; check-in giờ cao điểm tối; thu nốt công nợ; điểm danh lớp nhóm buổi tối.
- **Chức năng dùng:** như P1, thêm bộ lọc "Sắp hết hạn", "Còn nợ" và trang Công nợ.

### P3. Hoàng Đức Mạnh – Huấn luyện viên (`pt1`)
- **Bối cảnh:** 29 tuổi, dạy PT 1 kèm 1 và lớp Spinning; thu nhập phụ thuộc hoa hồng buổi PT.
- **Mục tiêu:** biết lịch dạy trong ngày; xác nhận buổi đã dạy để được tính hoa hồng; xem thu nhập của mình.
- **Việc hằng ngày:** xem Lịch PT; xác nhận Hoàn thành/Vắng/Hủy sau mỗi buổi; điểm danh lớp mình dạy; xem Hoa hồng và Bảng lương của mình.
- **Không được làm:** check-in, thu tiền, xem báo cáo doanh thu, xem hoa hồng của HLV khác.

### P4. Lê Minh Châu – Kế toán (`ketoan`)
- **Bối cảnh:** 32 tuổi, kế toán tổng hợp kiêm nhân sự – tiền lương.
- **Mục tiêu:** sổ thu khớp tiền thực nhận; công nợ được theo dõi; chấm công và bảng lương đúng quy chế.
- **Việc hằng ngày:** đối soát phiếu thu trong ngày; nhập chấm công; theo dõi công nợ; cuối ngày chốt sổ thu; cuối tháng tính bảng lương trình duyệt.
- **Chức năng dùng:** Phiếu thu (lọc theo ngày, hủy phiếu có lý do), Công nợ, Nhân viên, Chấm công, Hoa hồng, Bảng lương, Báo cáo, Tham số (xem).
- **Không được làm:** check-in, đăng ký gói, duyệt bảng lương.

### P5. Nguyễn Văn Quang – Quản lý (`admin`)
- **Bối cảnh:** 38 tuổi, chủ kiêm quản lý, thường xem số liệu cuối ngày trên máy tính/điện thoại.
- **Mục tiêu:** nắm doanh thu, số hội viên đang tập, công nợ, hiệu quả HLV; duyệt lương đúng hạn.
- **Việc hằng ngày:** xem Tổng quan, Báo cáo; rà công nợ; cuối tháng duyệt bảng lương; điều chỉnh gói tập và tham số khi có chính sách mới.
- **Quyền:** toàn quyền.

## 3. Người dùng gián tiếp (chưa có tài khoản)

| Persona | Vai trò | Cách xuất hiện trong app | Ghi chú |
|---|---|---|---|
| Bùi Thanh Tùng, Đặng Mai Phương | Nhân viên Sale | Được chọn ở ô "Nhân viên tư vấn" khi đăng ký gói, hưởng hoa hồng sale | Chưa có tài khoản để tự xem hoa hồng |
| Hội viên mới (khách vãng lai) | Hội viên | Lễ tân tạo hồ sơ, đăng ký gói, trả trước một phần | Phát sinh công nợ, cảnh báo khi check-in |
| Hội viên tập đều giờ cao điểm | Hội viên | Check-in sáng hoặc tối | Có người được cảnh báo sắp hết hạn, còn nợ |
| Hội viên hết hạn | Hội viên | Bị từ chối check-in, gia hạn tại quầy | Kiểm tra quy tắc chặn check-in |
| Hội viên gói PT | Hội viên | Được xếp lịch PT, HLV xác nhận buổi | Kiểm tra trùng lịch HLV, hoa hồng PT |

## 4. Kịch bản một ngày làm việc

Cột "Kết quả mong đợi" là điều script GYM-MP-02 kiểm tra trên giao diện thật.

| Giờ | Người dùng | Tình huống | Kết quả mong đợi | Quy tắc |
|---|---|---|---|---|
| 05:45 | P1 Lễ tân sáng | Đăng nhập, xem Tổng quan | Thấy số liệu đầu ngày | UC01, UC15 |
| 06:00–07:30 | P1 | Check-in 8 hội viên có gói hiệu lực | Mời vào; cảnh báo sắp hết hạn/còn nợ nếu có | UC07 |
| 06:40 | P1 | Hội viên hết hạn đến tập | Bị từ chối → gia hạn Gói 1 tháng, thu đủ → check-in được | UC04, UC05, UC07 |
| 07:10 | P1 | Khách vãng lai: tạo hồ sơ, Gói 3 tháng, trả trước 1.000.000 đồng | Còn nợ 600.000 đồng; check-in kèm cảnh báo nợ | UC02, UC04, BR công nợ |
| 07:45 | P1 | Hội viên tập sáng ra về | Lễ tân bấm Check-out, số "Đang có mặt" giảm | UC07 |
| 08:00–09:00 | P3 HLV | Xem lịch PT, xác nhận buổi đã dạy | Buổi chuyển Hoàn thành, sinh hoa hồng PT | UC10, UC13 |
| 09:05 | P3 | Thử mở Báo cáo | Bị chặn | Phân quyền |
| 09:30 | P1 | Đặt chỗ lớp nhóm cho hội viên mới | Hội viên có trong danh sách lớp | UC09 |
| 10:00 | P1 | Xếp lịch PT ngày mai 18:00 | Nếu HLV kín lịch thì bị từ chối, thử khung giờ khác đến khi được | UC10, chống trùng lịch |
| 10:05 | P1 | Thử mở Bảng lương | Bị chặn | Phân quyền |
| 10:30 | P4 Kế toán | Đối soát phiếu thu buổi sáng | Danh sách phiếu thu trong ngày | UC05 |
| 11:00 | P4 | Chấm công: Lan 05:45–14:00, Mạnh 08:12–17:00 | Lưu được; Mạnh đi muộn quá thời gian ân hạn | UC12, quy chế thưởng chuyên cần |
| 11:05 | P4 | Thử mở Check-in | Bị chặn | Phân quyền |
| 14:00 | P2 Lễ tân chiều | Nhận ca, lọc hội viên sắp hết hạn | Danh sách để gọi nhắc gia hạn | UC02 |
| 17:00–20:30 | P2 | Check-in 12 hội viên | Mời vào; chặn người đã check-in chưa check-out | UC07 |
| 18:15 | P2 | Hội viên mới trả nốt nợ, lễ tân gõ nhầm 700.000 đồng | Bị chặn thu vượt công nợ; thu lại 600.000 đồng, còn nợ 0 | UC05, chặn thu vượt |
| 18:30 | P2 | Thu công nợ hội viên cũ đến tập | Phiếu thu mới, công nợ giảm | UC06 |
| 19:30 | P2 | Điểm danh lớp nhóm | Điểm danh nếu buổi lớp đã đặt diễn ra hôm nay | UC09 |
| 21:00 | P5 Quản lý | Xem Tổng quan, Báo cáo, Công nợ cuối ngày | Doanh thu tăng đúng bằng số đã thu trong ngày | UC15 |
| 21:30 | P4 | Chốt sổ thu ngày | Tổng tiền phiếu thu chưa hủy trong ngày | UC05 |

Cuối tháng (ngoài phạm vi một ngày, đã có trong kiểm thử TC13, TC17–TC19 của GYM-TK-07): kế toán tính bảng lương, quản lý duyệt, sau duyệt không tính lại và không hủy phiếu thu thuộc kỳ đã duyệt.

## 5. Khoảng trống phát hiện khi mô phỏng

| # | Khoảng trống | Ảnh hưởng | Hướng xử lý đề xuất |
|---|---|---|---|
| 1 | Nhân viên Sale không có tài khoản | Sale không tự xem hoa hồng của mình | Thêm vai trò SALES, chỉ xem hội viên, đăng ký do mình tư vấn và hoa hồng của mình |
| 2 | Không có cổng hội viên | Hội viên không tự xem hạn gói, công nợ, tự đặt lớp | Đã có trong danh sách mở rộng (mục 6, cổng hội viên) |
| 3 | Check-out phụ thuộc lễ tân bấm tay; hội viên ra về không qua quầy thì lượt vẫn mở | Hội viên quay lại trong ngày bị báo "đã check-in lúc trước và chưa check-out"; số "Đang có mặt" bị thổi phồng | Tự đóng lượt sau N giờ (N đặt ở bảng tham số) hoặc cho check-in mới tự đóng lượt cũ |
| 4 | Chưa có bàn giao ca/chốt quỹ tiền mặt theo ca | Không đối chiếu được tiền mặt từng lễ tân | Báo cáo thu theo người thu và phương thức trong khoảng giờ ca |

Các khoảng trống trên chỉ ghi nhận, chưa sửa trong luồng mô phỏng này.
