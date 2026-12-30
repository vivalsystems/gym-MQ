# ADR-019. Đánh giá buổi tập và người dạy

- Trạng thái: Chấp nhận, 30/12/2026
- Quy tắc: BR-40; liên quan BR-11 (xác nhận buổi PT), BR-25 (phạm vi dữ liệu), BR-27 (dạy thay), BR-28 (cổng hội viên)

## Bối cảnh

Phòng gym chưa có cách nào biết hội viên hài lòng với lớp nào, người dạy nào, ngoài lời kể ở quầy. Báo cáo giữ chân (BR-29) cho biết ai đang nghỉ tập nhưng không cho biết vì sao.

## Quyết định

- Một bảng `Feedback`, mỗi phiếu gắn với đúng một lượt đặt lớp hoặc một buổi PT. Khóa duy nhất trên từng cột chặn hai phiếu cho một buổi; CHECK chặn điểm ngoài 1 đến 5 và phiếu không gắn buổi nào.
- Chỉ người đã được điểm danh Có mặt, hoặc có buổi PT Hoàn thành, mới chấm được. Hai điểm riêng: buổi tập và người dạy, vì lớp đông hay phòng nóng không phải lỗi của người dạy.
- Phiếu lưu người thực dạy buổi đó, kể cả dạy thay.
- Quản lý xem đủ, có tên hội viên để gọi lại xử lý. HLV chỉ xem điểm trung bình và nhận xét không kèm tên, ngày, buổi, và chỉ khi có từ `[FEEDBACK_MIN_MEMBERS]` hội viên khác nhau đã chấm. Trang chấm điểm nói trước điều này cho hội viên.
- Điểm không ảnh hưởng hoa hồng, lương, và không công khai cho hội viên khác.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Cho chấm bất cứ lúc nào, không cần đã tập | Người chưa học cũng chấm được, điểm mất ý nghĩa |
| Một điểm chung cho cả buổi | Không tách được vấn đề của phòng tập với vấn đề của người dạy |
| Ẩn tên với cả quản lý | Không gọi lại được khách không hài lòng |
| HLV xem ngay từng phiếu | Lớp ít người, nhìn giờ gửi là đoán ra ai chấm, hội viên sẽ ngại nói thật |
| Tính điểm vào lương | Cần quy chế thưởng riêng của doanh nghiệp; ngoài phạm vi |

## Hệ quả

- (+) Lọc điểm thấp ra được ngay hội viên cần gọi lại.
- (−) HLV vẫn có thể đoán ra người viết qua nội dung nhận xét.
- (−) Lớp chưa điểm danh thì hội viên chưa chấm được. "Việc hôm nay" đã nhắc lớp chưa điểm danh.

## Truy vết

- Mã nguồn: `src/lib/services/feedback.ts`, `src/app/hoi-vien/(cong)/danh-gia/`, `src/app/(app)/danh-gia/page.tsx`, `src/components/stars.tsx`.
- Migration: `20261230140000_danh_gia` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/danh-gia.test.mts` (7 ca), e2e TC45, TC45b, TC45c.
