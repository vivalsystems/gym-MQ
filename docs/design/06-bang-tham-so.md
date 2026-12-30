---
ma_tai_lieu: GYM-TK-06
ten: Bảng tham số nghiệp vụ
phien_ban: 1.0
ngay: 20/12/2026
---

# GYM-TK-06. Bảng tham số

Tham số lưu trong bảng `Setting(key, value, unit, description, effectiveFrom)`. Hàm `getSetting(key, date)` trả về bản ghi có `effectiveFrom ≤ date` gần nhất. Thay đổi tham số = **thêm bản ghi mới** với ngày hiệu lực mới, không sửa bản ghi cũ, nên số liệu quá khứ không đổi.

Trang Tham số chia theo nhóm (`src/lib/setting-form.ts`); nút "Đổi" ở từng dòng thêm bản ghi mới, không sửa bản ghi cũ. Tỷ lệ hiển thị và nhập theo phần trăm (5 là 5%), CSDL vẫn lưu dạng 0.05 như bảng dưới.

Các giá trị dưới đây là **chính sách nội bộ giả định của phòng gym mẫu**, không phải tham số pháp lý.

| Key | Giá trị mẫu | Đơn vị | Ý nghĩa | Hiệu lực từ |
|---|---|---|---|---|
| SALE_COMMISSION_RATE | 0.05 | tỷ lệ | Hoa hồng sale trên tiền thực thu | 01/01/2026 |
| PT_COMMISSION_RATE | 0.40 | tỷ lệ | Hoa hồng PT trên đơn giá buổi | 01/01/2026 |
| MAX_DISCOUNT_RATE | 0.20 | tỷ lệ | Giảm giá tối đa trên giá niêm yết | 01/01/2026 |
| FREEZE_MIN_DAYS | 7 | ngày | Số ngày bảo lưu tối thiểu mỗi lần (BR-18) | 01/01/2026 |
| FREEZE_MAX_DAYS | 30 | ngày | Tổng số ngày bảo lưu tối đa của một đăng ký | 01/01/2026 |
| FREEZE_MAX_TIMES | 2 | lần | Số lần bảo lưu tối đa của một đăng ký | 01/01/2026 |
| GYM_ADDRESS | 123 Nguyễn Trãi, Thanh Xuân, Hà Nội | | Địa chỉ in trên phiếu thu (giả định) | 01/01/2026 |
| GYM_PHONE | 024 3999 8888 | | Điện thoại in trên phiếu thu, hotline trên trang tư vấn (giả định) | 01/01/2026 |
| GYM_OPEN_HOURS | 05:30 - 22:00 hằng ngày | | Giờ mở cửa hiển thị cho khách trên trang tư vấn (giả định) | 01/01/2026 |
| STANDARD_WORK_DAYS | 26 | ngày | Ngày công chuẩn tháng | 01/01/2026 |
| WORK_START_TIME | 08:00 | giờ | Giờ bắt đầu ca hành chính để tính đi muộn | 01/01/2026 |
| LATE_GRACE_MINUTES | 10 | phút | Số phút đi muộn được miễn | 01/01/2026 |
| ATTENDANCE_BONUS | 300000 | đồng/tháng | Thưởng chuyên cần tối đa (quy chế thưởng nội bộ) | 01/01/2026 |
| ATTENDANCE_BONUS_DEDUCT_PER_LATE | 50000 | đồng/lần | Mức giảm thưởng chuyên cần mỗi lần đi muộn | 01/01/2026 |
| EXPIRY_WARNING_DAYS | 7 | ngày | Ngưỡng cảnh báo sắp hết hạn | 01/01/2026 |
| RENEWAL_GRACE_DAYS | 15 | ngày | Thời gian chờ sau khi gói hết hạn, đăng ký lại trong thời gian này vẫn tính là gia hạn (BR-29) | 01/01/2026 |
| RISK_ABSENT_DAYS_MEDIUM | 7 | ngày | Số ngày nghỉ tập để xếp nguy cơ trung bình (BR-29) | 01/01/2026 |
| RISK_ABSENT_DAYS_HIGH | 14 | ngày | Số ngày nghỉ tập để xếp nguy cơ cao (BR-29) | 01/01/2026 |
| RISK_RECENT_DAYS | 14 | ngày | Số ngày gần nhất tính tần suất tập hiện tại (BR-29) | 01/01/2026 |
| RISK_BASELINE_DAYS | 42 | ngày | Số ngày trước đó dùng làm tần suất nền của chính hội viên (BR-29) | 01/01/2026 |
| RISK_DROP_RATE | 0.5 | tỷ lệ | Mức giảm tần suất để xếp nguy cơ trung bình (BR-29) | 01/01/2026 |
| GYM_NAME | MQ Fitness | | Tên phòng gym hiển thị | 01/01/2026 |
| PORTAL_ACTIVATION_HOURS | 48 | giờ | Thời hạn của mã kích hoạt cổng hội viên (BR-28) | 01/01/2026 |
| QR_TTL_SECONDS | 60 | giây | Thời hạn của một mã QR check-in (BR-31) | 01/01/2026 |
| SELF_BOOKING_DAYS_AHEAD | 7 | ngày | Hội viên tự đặt lớp trước tối đa bao nhiêu ngày (BR-32) | 01/01/2026 |
| SELF_CANCEL_HOURS | 2 | giờ | Tự hủy chỗ muộn nhất trước giờ lớp (BR-32) | 01/01/2026 |
| PT_ABSENCE_NOTICE_HOURS | 12 | giờ | Báo nghỉ buổi PT trước ít nhất bao nhiêu giờ thì không bị trừ buổi (BR-35) | 01/01/2026 |
| PT_NO_SHOW_CHARGE | 1 | 1 = có, 0 = không | Vắng buổi PT không báo trước thì trừ một buổi (BR-35) | 01/01/2026 |
| PT_NO_SHOW_COMMISSION_SHARE | 1 | tỷ lệ | Phần hoa hồng PT được hưởng cho buổi vắng bị trừ (BR-35) | 01/01/2026 |
| FEEDBACK_WINDOW_DAYS | 7 | ngày | Số ngày sau buổi tập hội viên được gửi hoặc sửa đánh giá (BR-40) | 01/01/2026 |
| FEEDBACK_MIN_MEMBERS | 3 | hội viên | Số hội viên đã chấm tối thiểu để HLV xem được điểm và nhận xét về mình (BR-40) | 01/01/2026 |

Dữ liệu mẫu có thêm một bản ghi `SALE_COMMISSION_RATE = 0.06` hiệu lực từ ngày 01 của tháng hiện tại (khi chạy seed) để minh họa cơ chế mốc hiệu lực trước hội đồng: phiếu thu tháng trước tính 5%, tháng này tính 6%. Các giá trị "Hiệu lực từ 01/01/2026" ở trên cũng được seed lùi về đầu năm của dữ liệu mẫu.

## Tham số pháp lý (hướng phát triển)

Khi mở rộng bảng lương đầy đủ, các tham số sau thêm vào cùng bảng, mỗi giá trị ghi căn cứ văn bản và mốc hiệu lực, kiểm tra lại tại thời điểm triển khai: lương cơ sở, lương tối thiểu vùng, tỷ lệ đóng BHXH/BHYT/BHTN của người lao động và người sử dụng lao động, mức trần đóng, mức giảm trừ gia cảnh bản thân và người phụ thuộc, biểu thuế lũy tiến từng phần. MVP không dùng các tham số này.
