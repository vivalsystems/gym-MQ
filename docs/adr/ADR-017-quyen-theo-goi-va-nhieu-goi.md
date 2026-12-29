# ADR-017. Quyền theo từng gói, một đăng ký trực tuyến nhiều gói

- Trạng thái: Chấp nhận, 29/12/2026. Bổ sung ADR-016 (một đăng ký chọn nhiều gói).
- Quy tắc: BR-38 (quyền của gói); sửa BR-07, BR-10, BR-36, BR-37

## Bối cảnh

Chủ đề tài muốn bán riêng gói Yoga, Kickboxing và cho khách chọn nhiều gói trong một lần đăng ký. Trước đó mọi gói còn hạn đều đặt được mọi lớp nhóm, nên gói Yoga bán riêng không có ý nghĩa.

## Quyết định

**1. Mỗi gói tự khai báo quyền.** `gymAccess`: có tập tự do hay không. `classAccess`: `ALL` (mọi lớp), `NONE` (không gồm lớp) hoặc danh sách id loại lớp. Quản lý sửa ở trang Gói tập, không cần sửa code.

**2. Chép quyền vào đăng ký lúc bán**, theo nguyên tắc bản chụp gói của ADR-008. Đổi quyền của gói chỉ ảnh hưởng lượt bán sau.

**3. Gói đã bán giữ quyền cũ.** Khi nâng cấp, mọi đăng ký có sẵn nhận `ALL`; mọi gói trong danh mục nhận `NONE`, tức bán mới chỉ gồm tập tự do. Bản đang có dữ liệu được thêm loại lớp và gói Yoga, Kickboxing với giá mẫu.

**4. Một đăng ký trực tuyến có nhiều gói** (`OnlineRegistrationPackage`). Duyệt lập mỗi gói một `Subscription` và một phiếu thu, trong cùng transaction. Không gộp thành một hợp đồng vì mỗi gói có hạn, bảo lưu, công nợ riêng.

**5. Không cho mua trùng quyền.** Hai gói thời hạn mà gói này đã gồm hết quyền của gói kia, hoặc hai gói PT, thì không chọn cùng lúc.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Giữ gói tập tự do gồm mọi lớp | Gói Yoga chỉ có nghĩa với người không tập tự do; quản lý vẫn chọn được cách này bằng cách đặt gói thành "Mọi lớp nhóm" |
| Thêm loại gói `CLASS` cạnh MEMBERSHIP, PT | Gói vừa tập tự do vừa có Yoga không xếp được vào loại nào; báo cáo BR-29, BR-30 phải sửa theo |
| Bảng nối gói – loại lớp | Phải có thêm bảng nối cho bản chụp trên đăng ký; danh sách id ngắn, đọc cả cụm, không truy vấn ngược |
| Gói combo giá riêng | Chưa có yêu cầu giảm giá khi mua kèm |

## Hệ quả

- (+) Mở gói Zumba hay gói "tập tự do kèm Yoga" chỉ cần thêm ở trang Gói tập.
- (−) Sau nâng cấp, Zumba, Spinning, Body Pump, Boxing chưa thuộc gói nào đang bán; người mua mới không đặt được cho tới khi quản lý gắn các lớp này vào một gói.
- (−) Gói chỉ có lớp nhóm vẫn check-in được vào mọi ngày; hệ thống nhắc lễ tân, không chặn.
- (−) `classAccess` không có khóa ngoại tới `ClassType`. Ứng dụng không có chức năng xóa loại lớp.
- (−) Nhắc gia hạn (BR-06) và tỷ lệ gia hạn (BR-29) phải so cùng nhóm gói: gói 6 tháng còn chạy không làm mất lời nhắc gia hạn gói Yoga (`renewalKind`).
- (−) Bán tại quầy vẫn lập từng gói một.

## Truy vết

- Mã nguồn: `src/lib/package-access.ts`, `src/components/package-picker.tsx`, `src/lib/services/{registration,packages,checkin,schedule,portal,today,giu-chan}.ts`.
- Migration: `20261229180000_quyen_theo_goi_nhieu_goi` (SQLite và PostgreSQL).
- Kiểm thử: `tests/unit/quyen-goi.test.mts` (6 ca), `tests/unit/dang-ky-truc-tuyen.test.mts` (3 ca nhiều gói), e2e TC29c, TC34, TC35, TC35b.
