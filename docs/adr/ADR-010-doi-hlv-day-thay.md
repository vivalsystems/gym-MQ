# ADR-010. Đổi HLV dạy thay: sửa buổi tại chỗ, lưu HLV ban đầu

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-27 (đổi HLV dạy thay), liên quan BR-09 (không trùng lịch HLV), BR-11 (hoa hồng PT), BR-23 (khóa dòng)

## Bối cảnh

HLV A nghỉ (ốm, việc riêng, thi đấu) thì các buổi lớp và buổi PT đã xếp của A cần người dạy thay. Trước đây buổi đã tạo không đổi được HLV: lễ tân phải hủy buổi rồi tạo buổi mới cho HLV B. Cách đó có ba vấn đề:

1. Buổi lớp mới không mang theo danh sách đặt chỗ; hội viên phải đặt lại.
2. Không còn dấu vết "B dạy thay cho A, vì sao": báo cáo cuối tháng không phân biệt được buổi B dạy thật với buổi B dạy thay.
3. Buổi PT bị hủy chiếm một dòng CANCELLED, làm sai thống kê vắng/hủy của hội viên.

## Quyết định

- **Sửa HLV ngay trên buổi** (`ClassSession`, `PtSession`) thay vì hủy và tạo lại. Thêm hai cột:
  - `originalTrainerId`: HLV được xếp ban đầu. Ghi một lần ở lần đổi đầu tiên, giữ nguyên qua các lần đổi tiếp theo (A → B → C vẫn ghi A).
  - `substituteReason`: lý do, bắt buộc.
  Đổi về đúng HLV ban đầu thì xóa cả hai cột: buổi trở lại bình thường.
- **Chỉ đổi buổi SCHEDULED chưa bắt đầu.** Buổi đã dạy là dữ liệu lịch sử, đã sinh hoa hồng và chấm công, không sửa.
- **Người dạy thay** phải là nhân viên vị trí TRAINER đang làm việc, khác HLV hiện tại, và không trùng lịch (dùng lại `trainerBusy` của BR-09).
- **Hoa hồng PT tính theo người dạy thật.** `completePtSession` đã lấy `PtSession.trainerId`, nên B dạy thay nhận hoa hồng buổi đó; gói PT (`Subscription.trainerId`) vẫn thuộc A, A vẫn phụ trách các buổi còn lại.
- **Khóa (ADR-001):** khóa chủ thể của buổi trước (buổi lớp; với PT là đăng ký, cùng thứ tự với `createPtSession`, `completePtSession`), rồi khóa dòng HLV mới, rồi mới kiểm tra trùng lịch. Ghi bằng cập nhật có điều kiện `WHERE status = 'SCHEDULED' AND trainerId = <HLV vừa đọc>`.
- **Ràng buộc CSDL (ADR-002, chỉ PostgreSQL):** `CHECK (originalTrainerId IS NULL OR (originalTrainerId <> trainerId AND substituteReason IS NOT NULL))`.
- **Quyền:** Quản lý, Lễ tân (`ACTION_ROLES.trainerSubstitute`, route `/day-thay`). HLV không tự đổi người dạy buổi của mình. Sau khi đổi, B thấy buổi đó trong lịch và điểm danh/xác nhận được (quyền kiểm theo HLV của buổi); B vẫn không xem hồ sơ hội viên của A (BR-25).
- **Tiện ích "HLV A nghỉ"** (`/day-thay`): chọn HLV và khoảng ngày, liệt kê mọi buổi chưa diễn ra của A, mỗi buổi kèm danh sách HLV còn rảnh đúng khung giờ. Danh sách rảnh tính bằng số truy vấn cố định (nạp một lần lịch của mọi HLV trong khoảng, so khung giờ trong bộ nhớ, như ADR-009), không gọi `trainerBusy` cho từng cặp buổi × HLV.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Hủy buổi, tạo buổi mới cho B | Mất danh sách đặt chỗ, mất dấu vết dạy thay, sai thống kê hủy (bối cảnh ở trên) |
| Bảng riêng `Substitution` (lịch sử mọi lần đổi) | Đầy đủ hơn nhưng mọi truy vấn lịch, hoa hồng phải nối thêm bảng. Lịch sử từng lần đổi đã có trong nhật ký thao tác (BR-19, hành động `SUBSTITUTE`, chi tiết JSON gồm HLV trước, HLV sau, lý do) |
| Đổi HLV phụ trách cả gói PT | Sai nghiệp vụ: A chỉ nghỉ vài ngày, gói vẫn của A |
| Cho HLV tự chọn người dạy thay | HLV không thấy lịch của người khác (BR-25); điều phối là việc của lễ tân |

## Hệ quả

- Báo cáo có thể tách "buổi dạy thay" bằng `originalTrainerId IS NOT NULL`.
- Thêm một nơi ghi vào `ClassSession`/`PtSession`; mọi nơi ghi đều qua khóa dòng và cập nhật có điều kiện, nên không ghi đè thao tác hoàn thành/hủy buổi xảy ra cùng lúc.
- Chưa có: thông báo cho hội viên khi đổi HLV (cần kênh SMS/Zalo, ngoài phạm vi).

## Truy vết

- Mã nguồn: `src/lib/services/day-thay.ts`, `src/app/(app)/day-thay/`, nút "Đổi HLV" ở `classes/[id]/page.tsx` và `pt/page.tsx`.
- Migration: `prisma/migrations/20261221150000_day_thay`, `prisma/postgresql/migrations/20261221150000_day_thay` (có CHECK).
- Kiểm thử: `tests/unit/day-thay.test.mts` (6 ca), `tests/unit/so-truy-van.test.mts` (tiện ích dạy thay không N+1), `tests/pg/tranh-chap.test.mts` ca BR-27 (8 buổi chồng giờ cùng nhờ một HLV → đúng 1 buổi nhận được; tắt khóa dòng HLV thì ca này đỏ), e2e TC28.
