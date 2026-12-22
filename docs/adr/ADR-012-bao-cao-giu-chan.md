# ADR-012. Báo cáo giữ chân hội viên: tính lúc xem, phân loại theo ngưỡng trong bảng tham số

- Trạng thái: Chấp nhận, 23/12/2026
- Quy tắc: BR-29 (tỷ lệ gia hạn, nguy cơ nghỉ tập), liên quan BR-01 (thời hạn gói), BR-18 (bảo lưu)

## Bối cảnh

Màn hình "sắp hết hạn" (BR-06) chỉ báo khi gói gần hết, lúc đó hội viên có thể đã bỏ tập từ lâu. Quản lý cần hai thông tin: bao nhiêu người gia hạn khi gói hết hạn, và ai đang có dấu hiệu nghỉ tập khi gói vẫn còn hạn để gọi điện kịp thời. Dữ liệu cần thiết (đăng ký, bảo lưu, check-in) đã có sẵn.

## Quyết định

**Tỷ lệ gia hạn** (`renewalReport`)

- Nhóm theo tháng hết hạn của gói thời hạn. Mỗi hội viên tính một lần mỗi tháng, theo gói hết hạn muộn nhất.
- Đã gia hạn: có đăng ký gói thời hạn khác, chưa hủy, kết thúc muộn hơn và bắt đầu không quá `[RENEWAL_GRACE_DAYS]` ngày sau ngày hết hạn. Mua sớm trước khi gói cũ hết cũng là gia hạn.
- Chưa gia hạn nhưng còn trong thời gian chờ thì là "Đang chờ", tháng đó ghi "tạm tính". Chỉ số đại diện ở đầu trang lấy tháng gần nhất đã đủ kết quả.
- Thời gian chờ lấy theo giá trị hiệu lực tại **ngày hết hạn** của gói: đổi tham số không làm đổi tỷ lệ các tháng cũ.

**Nguy cơ nghỉ tập** (`riskReport`, `classifyRisk`)

- Đối tượng: hội viên có gói thời hạn còn hiệu lực hôm nay, không đang bảo lưu.
- Chỉ đếm **ngày được quyền tập** (gói còn hạn và không bảo lưu). Kỳ bảo lưu và khoảng hở giữa hai gói không bị coi là nghỉ tập.
- Nguy cơ cao: nghỉ từ `[RISK_ABSENT_DAYS_HIGH]` ngày. Trung bình: nghỉ từ `[RISK_ABSENT_DAYS_MEDIUM]` ngày, hoặc tần suất gần đây giảm từ `[RISK_DROP_RATE]` so với tần suất trước đó của **chính người đó**.
- Hội viên mới, chưa đủ lịch sử, chỉ xét theo số ngày nghỉ.
- Có mặt = check-in, hoặc buổi PT hoàn thành, hoặc được điểm danh lớp.

**Tính lúc xem, không lưu cột nguy cơ.** Mức nguy cơ đổi theo từng ngày trôi qua, lưu lại sẽ phải có tác vụ chạy đêm để cập nhật.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Mô hình học máy dự đoán nghỉ tập | Một phòng gym không đủ dữ liệu để huấn luyện và kiểm chứng; lễ tân không giải thích được vì sao một người bị xếp nguy cơ |
| Một ngưỡng tần suất chung (ví dụ dưới 2 buổi/tuần) | Người vốn tập 1 buổi/tuần luôn bị báo, người giảm từ 6 xuống 2 buổi lại lọt |
| Đếm ngày lịch từ lần check-in cuối | Người vừa hết bảo lưu bị báo nhầm |
| Bỏ những người "đang chờ" khỏi mẫu số | Người mua sớm vẫn được đếm nên tỷ lệ tháng hiện tại bị đẩy lên gần 100% |
| Lưu mức nguy cơ vào `Member` | Cần tác vụ định kỳ; lệch số khi sửa check-in, bảo lưu hoặc tham số |

## Hệ quả

- (+) Không thêm bảng hay cột; chỉ thêm sáu tham số.
- (+) Số câu truy vấn cố định, có test chống N+1 (ADR-009).
- (−) Đọc check-in của mọi hội viên đang tập trong 56 ngày mỗi lần mở trang. Phù hợp quy mô một phòng gym; dữ liệu lớn hơn nhiều thì cần gom theo ngày ở CSDL.
- (−) Ngưỡng là chính sách giả định, chưa hiệu chỉnh bằng dữ liệu thật. Quản lý chỉnh trên trang Tham số.
- (−) Hội viên chỉ có gói PT không nằm trong báo cáo: gói PT tính theo buổi, theo dõi ở lịch PT.

## Truy vết

- Mã nguồn: `src/lib/services/giu-chan.ts`, `src/app/(app)/reports/giu-chan/page.tsx`, `src/components/renewal-chart.tsx`.
- Migration tham số: `20261223010000_tham_so_giu_chan` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/giu-chan.test.mts` (9 ca), `tests/unit/so-truy-van.test.mts` (2 ca), e2e TC30.
