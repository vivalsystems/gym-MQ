# ADR-008. Khóa ngoại kép và bản chụp gói tại thời điểm bán

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-01, BR-03, BR-04 (toàn vẹn chứng từ)

## Bối cảnh

1. `Payment`, `CheckIn`, `PtSession` lưu cả `subscriptionId` và `memberId` (để truy vấn nhanh theo hội viên). Khóa ngoại đơn chỉ bảo đảm hai giá trị **tồn tại**, không bảo đảm chúng **khớp nhau**: một lỗi lập trình hoặc một lệnh nhập tay có thể ghi phiếu thu của đăng ký hội viên A nhưng `memberId` của B; báo cáo theo hội viên sai mà không ai biết.
2. `Package` sửa được tên, loại, số ngày. Đăng ký đã lưu giá (`listPrice`, `discount`, `finalAmount`) và số buổi PT (`sessionsTotal`) nhưng tên gói hiển thị trên phiếu thu, hồ sơ hội viên vẫn đọc từ gói **hiện tại**. Đổi tên gói tháng sau là phiếu thu tháng trước in ra tên khác lúc bán.

## Quyết định

- `Subscription` có `@@unique([id, memberId])`. `Payment`, `CheckIn`, `PtSession` tham chiếu `(subscriptionId, memberId) → Subscription(id, memberId)`. CSDL từ chối bản ghi mà hội viên không khớp với hội viên của đăng ký.
- `Subscription` lưu thêm `packageName`, `packageType`, `durationDays` khi bán. Mọi màn hình, phiếu in, báo cáo, chatbot và quy tắc nghiệp vụ (gói PT hay gói thời hạn) đọc từ bản chụp.
- Migration điền bản chụp cho đăng ký cũ từ gói hiện tại; trên PostgreSQL thêm cột cho phép NULL → điền → đặt NOT NULL. Nếu CSDL cũ có bản ghi lệch hội viên, migration dừng lại (đúng ý đồ: phải sửa dữ liệu trước).

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Bỏ cột `memberId` ở bảng con, luôn join qua đăng ký | Hết dư thừa nhưng mọi truy vấn theo hội viên phải join thêm một bảng; dư thừa có kiểm soát bằng khóa ngoại kép rẻ hơn |
| Trigger kiểm tra | Cú pháp trigger khác nhau giữa SQLite và PostgreSQL; khóa ngoại kép mô tả được ngay trong `schema.prisma` |
| Không cho sửa gói đã bán, chỉ cho tạo gói mới | Đúng nhưng cứng nhắc cho người dùng; bản chụp giải quyết tận gốc |
| Lưu bản chụp dạng JSON toàn bộ gói | Khó truy vấn, khó ràng buộc kiểu; ba cột tường minh là đủ (giá và số buổi đã có cột riêng) |

## Hệ quả

- (+) Toàn vẹn chứng từ do CSDL bảo đảm trên cả SQLite và PostgreSQL (đã thử nâng cấp CSDL mẫu 142 đăng ký, 157 phiếu thu: không lỗi khóa ngoại).
- (+) Hợp đồng và phiếu thu đã lập không đổi khi bảng giá đổi, đúng tính chất chứng từ.
- (−) `packageId` vẫn giữ để thống kê theo gói hiện hành; người đọc mã cần phân biệt "gói đang bán" (`package`) và "gói đã bán" (bản chụp).

## Truy vết

- Schema, migration `20261221140000_khoa_ngoai_kep_snapshot_goi` (SQLite và PostgreSQL).
- Mã: `src/lib/services/subscription.ts` (ghi bản chụp), các trang hội viên/đăng ký/công nợ/check-in/bảng điều khiển/phiếu in, `report.ts`, `checkin.ts`, `schedule.ts`, `assistant/tools.ts`.
- Test: `tests/unit/thiet-ke.test.mts` (ADR-008, 2 ca).
