# ADR-020. Khách tiềm năng: bảng riêng, một người phụ trách, lễ tân lập gói

- Trạng thái: Chấp nhận, 30/12/2026
- Quy tắc: BR-41; dùng lại BR-12 (hoa hồng sale), BR-23, BR-24, BR-25

## Bối cảnh

Sale chỉ chăm được khách cũ vì app không có chỗ ghi người hỏi giá mà chưa mua. Khi khách quay lại, lễ tân nhập lại từ đầu và dễ quên chọn nhân viên tư vấn, sale mất hoa hồng. Mặt khác sale không được tự lập gói, thu tiền, vì như vậy người bán tự ghi nhận hoa hồng cho mình.

## Quyết định

**1. Bảng riêng `Prospect`, không phải hội viên.** Người chưa mua không có mã hội viên, không lẫn vào số hội viên và báo cáo. Lịch sử gọi ở `ProspectCall`.

**2. Mỗi số một người chăm.** Cột `openPhone` duy nhất, chỉ có khi khách chưa đóng, giống `OnlineRegistration.openPhone`. Người thêm trùng được báo tên đồng nghiệp đang phụ trách, không được xem khách.

**3. Sale chăm, lễ tân lập gói.** Lập gói tạo hội viên, đăng ký, phiếu thu và đóng khách trong một transaction. Người hưởng hoa hồng lấy từ `ownerId`, không lấy từ form, nên không chọn nhầm hoặc đổi được khi gửi form.

**4. Không mua thì xóa dữ liệu cá nhân ngay**, chỉ giữ gói quan tâm và lý do, cùng cách với từ chối đăng ký trực tuyến và cùng căn cứ đã ghi ở ADR-016. Nhật ký thao tác chỉ ghi số thứ tự khách, không ghi tên và số.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Thêm trạng thái "tiềm năng" vào `Member` | Mọi truy vấn hội viên, báo cáo, cổng, check-in phải loại trừ thêm một trạng thái |
| Dùng chung `OnlineRegistration` | Bảng đó cần giờ tập, mật khẩu và duyệt là giả định đã thu tiền (BR-37), không có người phụ trách và lịch gọi |
| Cho sale tự lập gói | Người bán tự ghi nhận doanh số và hoa hồng cho mình |

## Hệ quả

- (+) Tới ngày hẹn, khách tự hiện ở Việc hôm nay của người phụ trách.
- (−) Khách không mua rồi quay lại thì phải nhập lại, vì thông tin đã xóa.
- (−) Lễ tân bán thẳng mà không chọn đúng người phụ trách thì khách vẫn còn trong danh sách gọi; trang chi tiết hiện mã hồ sơ hội viên trùng số để sale nhận ra.
- (−) Khách tự đăng ký trực tuyến không tự gắn với sale đang chăm; phiếu giả định vốn không sinh hoa hồng (BR-37).

## Truy vết

- Mã nguồn: `src/lib/services/{prospect,subscription,today}.ts`, `src/lib/scope.ts`, `src/app/(app)/khach-tiem-nang/`, `src/app/(app)/subscriptions/{actions.ts,new/page.tsx}`.
- Migration: `20261230200000_khach_tiem_nang` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/khach-tiem-nang.test.mts` (9 ca), `tests/pg/tranh-chap.test.mts` (1 ca), e2e TC46, TC46b, TC47, TC47b.
