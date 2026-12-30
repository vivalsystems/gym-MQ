# ADR-018. Liên hệ phòng gym: tin theo loại việc, trả lời không đồng bộ

- Trạng thái: Chấp nhận, 30/12/2026
- Quy tắc: BR-39; liên quan BR-23 (khóa dòng), BR-25 (phạm vi dữ liệu), BR-28 (cổng hội viên)

## Bối cảnh

Hội viên chỉ trao đổi được với phòng gym trong yêu cầu lịch tập (BR-34), mà chỉ khách có gói PT mới có. Người muốn xin bảo lưu, hỏi về gói hay góp ý thì không có chỗ gửi.

## Quyết định

**1. Tin theo loại việc, trả lời khi rảnh.** `ContactThread` là một cuộc trao đổi, `ContactMessage` là từng tin (chỉ thêm). Hội viên chọn loại việc rồi viết; lễ tân trả lời ngay trong đó.

**2. Một cột cho biết tin nào đang chờ.** `waitingSince` có giá trị từ tin đầu tiên chưa được trả lời, về NULL khi phòng gym trả lời. Menu, Việc hôm nay và trang Tin hội viên cùng đọc cột này nên không lệch nhau. Không có cột trạng thái riêng.

**3. Chống trả lời chồng nhau.** Nút gửi kèm id tin cuối đang hiện. Đồng nghiệp vừa trả lời hoặc hội viên vừa nhắn thêm thì báo xem lại và giữ nội dung đang soạn.

**4. Tin chưa trả lời lần nào thì không bỏ qua được.** Nút "Không cần trả lời thêm" chỉ có sau khi phòng gym đã trả lời ít nhất một lần, để lễ tân không làm mất câu hỏi của khách.

**5. Hội viên chỉ thấy "Phòng gym"**, giống BR-34. Nhật ký thao tác ghi ai xử lý tin nào, không chép nội dung.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Chat trực tuyến | Cần người trực liên tục và kênh đẩy thời gian thực; khách chờ lâu sẽ thất vọng hơn là không có |
| Bình luận công khai | Phải có người kiểm duyệt, dễ lộ thông tin cá nhân |
| Xin bảo lưu tạo thẳng kỳ bảo lưu chờ duyệt | Phòng gym cần hỏi lại ngày, lý do; lễ tân bấm vào gói từ trang tin là bảo lưu được ngay (BR-18) |

## Hệ quả

- (+) Mọi hội viên có một chỗ để hỏi; quản lý thấy tin nào chờ lâu.
- (−) Hội viên phải mở cổng mới biết có trả lời, vì hệ thống chưa gửi SMS, Zalo hay thông báo đẩy. Việc gấp vẫn phải gọi điện.
- (−) Chưa có thời hạn trả lời và nhắc quá hạn; mới hiện số giờ đã chờ.

## Truy vết

- Mã nguồn: `src/lib/services/contact.ts`, `src/app/hoi-vien/(cong)/lien-he/`, `src/app/(app)/tin-hoi-vien/`, `src/lib/services/today.ts`.
- Migration: `20261230070000_tin_hoi_vien` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/lien-he.test.mts`, `tests/pg/tranh-chap.test.mts`, e2e TC44, TC44b, TC44c.
