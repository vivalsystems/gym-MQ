---
ma_tai_lieu: GYM-TK-06
ten: Bảng tham số nghiệp vụ
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-06. Bảng tham số

Tham số lưu trong bảng `Setting(key, value, unit, description, effectiveFrom)`. Hàm `getSetting(key, date)` trả về bản ghi có `effectiveFrom ≤ date` gần nhất. Thay đổi tham số = **thêm bản ghi mới** với ngày hiệu lực mới, không sửa bản ghi cũ, nên số liệu quá khứ không đổi.

Các giá trị dưới đây là **chính sách nội bộ giả định của phòng gym mẫu**, không phải tham số pháp lý.

| Key | Giá trị mẫu | Đơn vị | Ý nghĩa | Hiệu lực từ |
|---|---|---|---|---|
| SALE_COMMISSION_RATE | 0.05 | tỷ lệ | Hoa hồng sale trên tiền thực thu | 01/01/2026 |
| PT_COMMISSION_RATE | 0.40 | tỷ lệ | Hoa hồng PT trên đơn giá buổi | 01/01/2026 |
| MAX_DISCOUNT_RATE | 0.20 | tỷ lệ | Giảm giá tối đa trên giá niêm yết | 01/01/2026 |
| STANDARD_WORK_DAYS | 26 | ngày | Ngày công chuẩn tháng | 01/01/2026 |
| WORK_START_TIME | 08:00 | giờ | Giờ bắt đầu ca hành chính để tính đi muộn | 01/01/2026 |
| LATE_GRACE_MINUTES | 10 | phút | Số phút đi muộn được miễn | 01/01/2026 |
| LATE_PENALTY_PER_TIME | 30000 | đồng/lần | Mức phạt mỗi lần đi muộn | 01/01/2026 |
| EXPIRY_WARNING_DAYS | 7 | ngày | Ngưỡng cảnh báo sắp hết hạn | 01/01/2026 |
| GYM_NAME | Vival Fitness | | Tên phòng gym hiển thị | 01/01/2026 |

Dữ liệu mẫu có thêm một bản ghi `SALE_COMMISSION_RATE = 0.06` hiệu lực từ 01/12/2026 để minh họa cơ chế mốc hiệu lực trước hội đồng: phiếu thu tháng 11 tính 5%, tháng 12 tính 6%.

## Tham số pháp lý (hướng phát triển)

Khi mở rộng bảng lương đầy đủ, các tham số sau thêm vào cùng bảng, mỗi giá trị ghi căn cứ văn bản và mốc hiệu lực, kiểm tra lại tại thời điểm triển khai: lương cơ sở, lương tối thiểu vùng, tỷ lệ đóng BHXH/BHYT/BHTN của người lao động và người sử dụng lao động, mức trần đóng, mức giảm trừ gia cảnh bản thân và người phụ thuộc, biểu thuế lũy tiến từng phần. MVP không dùng các tham số này.
