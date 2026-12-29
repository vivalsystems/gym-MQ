# ADR-015. Lịch PT cố định, yêu cầu lịch tập, vắng không báo trước

- Trạng thái: Chấp nhận, 29/12/2026
- Quy tắc: BR-33 (lịch PT cố định), BR-34 (yêu cầu lịch tập), BR-35 (vắng buổi PT); liên quan BR-01, BR-09, BR-11, BR-18, BR-23, BR-25, BR-27, BR-30

## Bối cảnh

Học viên mua gói PT theo khung giờ của họ, ví dụ Thứ 2, 4, 6 lúc 18:00. Trước đây lễ tân thỏa thuận giờ bên ngoài rồi nhập tay từng buổi, và lúc bán gói hệ thống không kiểm tra HLV có rảnh suốt khóa hay không. Học viên cũng không có kênh nào trong hệ thống để xin giờ hoặc đổi giờ. Vắng buổi không bị trừ, nên HLV giữ giờ mà không có kết quả.

## Quyết định

**1. Khung giờ lưu trên đăng ký, buổi tập vẫn là từng dòng `PtSession` (BR-33).** `Subscription` thêm `ptWeekdays`, `ptStartTime`, `ptDurationMin`. Từ khung giờ, hệ thống sinh đủ số buổi còn lại thành các dòng `PtSession`, nên BR-09, BR-11, BR-27 và mọi màn hình cũ dùng lại nguyên vẹn.

- Ngày vướng (HLV hoặc hội viên có lịch khác, gói bảo lưu, buổi đã hủy) được báo riêng, buổi đó dời sang ngày kế tiếp của khung.
- Bán gói kèm khung giờ: phải xếp đủ số buổi trong hạn gói, thiếu thì không bán theo khung đó. Đổi khung giữa khóa: xếp được bao nhiêu báo bấy nhiêu.
- Đổi khung giờ: buổi đã tập và buổi diễn ra trong `PT_ABSENCE_NOTICE_HOURS` giờ tới giữ nguyên, để đổi lịch không thành cách né BR-35. Các buổi chưa tập khác sửa tại chỗ, giữ `id`; giờ cũ nằm trong nhật ký thao tác.
- Hủy một buổi (không trừ) thì tự có buổi bù ở cuối lịch. Bảo lưu gói (BR-18) thì các buổi trong kỳ tự dời. Hủy đăng ký thì các buổi chưa tập trả lại giờ cho HLV.

**2. Yêu cầu có cấu trúc thay cho chat tự do (BR-34).** `PtScheduleRequest` giữ phương án đang nằm trên bàn, `PtScheduleTurn` giữ mọi lượt trao đổi (chỉ thêm).

```
PENDING (chờ phòng gym) --đề nghị giờ khác--> OFFERED (chờ hội viên) --gửi lại giờ khác--> PENDING
PENDING / OFFERED --bên đang được hỏi đồng ý--> ACCEPTED, sinh buổi trong cùng transaction
PENDING / OFFERED --từ chối / rút / gói bị hủy--> REJECTED / WITHDRAWN / CLOSED
```

- `openSubscriptionId` UNIQUE: mỗi gói tối đa một yêu cầu đang mở, CSDL tự chặn (cùng cách với `CheckIn.openDay`, ADR-002).
- `version`: nút Đồng ý gửi kèm phiên bản đang xem. Bên kia vừa sửa phương án thì bị từ chối, không chốt nhầm giờ.

**3. Vắng không báo trước thì trừ buổi (BR-35), chỉnh được bằng ba tham số.**

| Tham số | Mặc định | Lý do chọn |
|---|---|---|
| `PT_ABSENCE_NOTICE_HOURS` | 12 giờ | Buổi 6:00 sáng thì báo trước 18:00 hôm trước, HLV còn kịp nhận khách khác. Là giá trị đề xuất, phòng gym tự chỉnh |
| `PT_NO_SHOW_CHARGE` | 1 | Chủ đề tài chốt: có trừ |
| `PT_NO_SHOW_COMMISSION_SHARE` | 1 | HLV đã giữ giờ và phòng gym vẫn ghi nhận tiền buổi đó. Đặt 0.5 để trả một nửa, 0 để không trả |

Buổi vắng bị trừ cũng tính vào phần đã thực hiện của doanh thu (BR-30), nhưng không tính là một lần đến tập trong báo cáo giữ chân (BR-29).

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Chat tự do giữa hội viên và phòng gym | Không có kết quả rõ ràng, lễ tân vẫn phải đọc rồi nhập tay lịch |
| Chỉ lưu khung giờ, tính buổi lúc xem | Mọi kiểm tra trùng lịch, dạy thay, hoa hồng phải hiểu thêm một loại buổi "ảo" |
| Hủy hết buổi cũ, tạo buổi mới khi đổi khung giờ | Danh sách đầy dòng "Đã hủy", mất liên kết `id` |
| Từ chối cả khung khi vướng một ngày | HLV dạy lớp nhóm một buổi trong hai tháng là không bán được khung đó |

## Hệ quả

- (+) Bán xong là có lịch cả khóa; biết ngày vướng trước khi lưu.
- (−) Một khung giờ dùng chung một giờ cho mọi thứ đã chọn. Học viên tập Thứ 2 lúc 18:00 và Thứ 7 lúc 8:00 thì dùng "Dời" cho từng buổi.
- (−) Lễ tân thấy yêu cầu mới qua số đếm trên menu và trang Lịch PT khi tải trang; chưa có thông báo đẩy, tin nhắn.
- (−) "Phòng gym hủy" không trừ buổi ở mọi thời điểm. Nhật ký thao tác ghi người bấm để quản lý kiểm tra.
- Buổi đã ghi Vắng trước khi nâng bản không bị trừ. Buổi ghi Vắng sau khi nâng bản bị trừ, kể cả gói bán trước đó: cần báo hội viên, hoặc đặt `PT_NO_SHOW_CHARGE = 0` tới ngày áp dụng.

## Truy vết

- Mã nguồn: `src/lib/pt-pattern.ts`, `src/lib/services/{pt-schedule,pt-request,schedule,freeze,subscription}.ts`, `src/app/(app)/yeu-cau-lich/`, `src/app/hoi-vien/(cong)/lich-pt/`, `src/components/{pt-slot-picker,pt-request-thread}.tsx`.
- Migration: `20261229040000_lich_pt_co_dinh` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/lich-pt.test.mts` (18 ca), `tests/pg/tranh-chap.test.mts` (BR-33, BR-34), e2e TC32, TC33, TC33b.
