# ADR-006. Không tin tham số Server Action; phạm vi HLV cho buổi lớp

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-25 (mở rộng ADR-004)

## Bối cảnh

Next.js cho phép gắn sẵn tham số vào Server Action bằng `.bind(null, id, "DONE")`. Trông như tham số do máy chủ quyết định, nhưng thực chất giá trị được gửi kèm từ trình duyệt và **có thể bị sửa**. Kiểu TypeScript `"DONE" | "CANCELLED"` chỉ kiểm tra lúc biên dịch.

Rà soát tìm thấy hai lỗ hổng cùng loại IDOR:
1. `bookingStatusAction(bookingId, sessionId, status)`: kiểm tra HLV dạy `sessionId` nhưng không kiểm tra `bookingId` có thuộc `sessionId` không → HLV ghép `bookingId` của lớp HLV khác với `sessionId` lớp mình là điểm danh được lớp người khác.
2. Tham số `status` không kiểm tra lúc chạy → có thể ghi một trạng thái ngoài miền giá trị (Bảng miền giá trị trạng thái, GYM-TK-03).

Ngoài ra trang chi tiết buổi lớp cho HLV xem buổi của HLV khác (tên, mã hội viên đặt chỗ) và luôn nạp toàn bộ danh sách hội viên cho ô "đặt chỗ" kể cả khi người xem không có quyền đặt.

## Quyết định

- Mọi tham số dạng liệt kê của Server Action kiểm tra lại lúc chạy bằng `oneOf(value, [...])` (`src/lib/action.ts`).
- Quan hệ cha-con phải được kiểm ở tầng nghiệp vụ: `setBookingStatus(bookingId, status, expectSessionId)` từ chối nếu lượt đặt không thuộc buổi đã kiểm quyền.
- Trang chi tiết buổi lớp: HLV chỉ xem buổi mình dạy (khác → 404); danh sách hội viên chỉ nạp khi người xem có quyền đặt chỗ.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Không dùng `.bind`, đưa mọi thứ vào form và kiểm bằng zod | Đúng nhưng phải sửa toàn bộ 25 chỗ dùng `.bind`; `oneOf` + kiểm quan hệ đạt cùng mức an toàn với thay đổi nhỏ |
| Chỉ ẩn nút ở giao diện | Ẩn nút không phải kiểm soát truy cập; gọi thẳng Server Action vẫn được |

## Hệ quả

- (+) Quy tắc ghi nhớ cho người phát triển: "tham số từ trình duyệt, kể cả tham số bind, đều là dữ liệu chưa tin cậy; kiểm quyền trên **chính bản ghi bị sửa**, không trên bản ghi khác do client khai".
- (−) Mỗi Server Action mới có tham số liệt kê phải nhớ gọi `oneOf`.

## Truy vết

- Mã: `src/lib/action.ts` (`oneOf`), `src/app/(app)/classes/actions.ts`, `src/app/(app)/pt/actions.ts`, `src/lib/services/schedule.ts` (`setBookingStatus`), `src/app/(app)/classes/[id]/page.tsx`.
- Test: `tests/unit/thiet-ke.test.mts` ("Đổi trạng thái đặt chỗ phải đúng buổi lớp"), `tests/e2e.mjs` TC26 (ma trận quyền 80 ô).
