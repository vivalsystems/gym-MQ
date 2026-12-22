# ADR-004. Phạm vi dữ liệu theo bản ghi (chống IDOR)

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-21 (Sale chỉ xem đăng ký do mình bán), BR-25 (HLV chỉ xem hội viên mình phụ trách)

## Bối cảnh

Ma trận quyền `ROUTE_ROLES` trả lời "vai trò này **có vào được** trang `/members` không". Chưa trả lời "trong trang đó, người này **được thấy bản ghi nào**". Hệ quả trước đây: HLV xem được toàn bộ danh sách, số điện thoại, công nợ của mọi hội viên; đổi id trên URL `/members/123` là xem được hội viên bất kỳ. Đây là lỗi IDOR, thuộc nhóm A01 Broken Access Control (đứng đầu OWASP Top 10).

Một số trang form (`/subscriptions/new`, `/members/[id]/edit`) chỉ kiểm tra quyền ở Server Action khi ghi, còn trang thì ai đăng nhập cũng mở được và thấy danh sách hội viên trong ô chọn.

## Quyết định

- Gom quy tắc phạm vi vào **một chỗ**: `src/lib/scope.ts`.
  - `memberScope(session)`: HLV chỉ thấy hội viên có đăng ký `trainerId = mình` đang hiệu lực hoặc bảo lưu.
  - `subscriptionScope(session)`: HLV chỉ thấy đăng ký mình phụ trách; Sale chỉ thấy đăng ký mình bán.
- Trang danh sách và trang chi tiết đều ghép điều kiện phạm vi **vào truy vấn** (`findFirst({ where: within(scope, { id }) })`). Bản ghi ngoài phạm vi trả **404 như không tồn tại**, không phải "không có quyền" (không xác nhận cho người dò rằng id đó có thật).
- Trang form chỉ dành cho vai trò ghi dùng `requirePageRole(...)`: không đủ quyền → 404.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Kiểm tra sau khi đọc (`if (s.trainerId !== me) notFound()`) | Dễ quên ở trang danh sách; dữ liệu đã đọc lên bộ nhớ. Ghép vào `where` thì CSDL không trả bản ghi ngoài phạm vi |
| Row-Level Security của PostgreSQL | Mạnh nhưng không chạy trên SQLite (demo) và phải truyền người dùng vào phiên CSDL; quá tầm đồ án |
| Lớp Policy riêng cho từng model (kiểu MVC truyền thống) | Cùng ý tưởng; với TypeScript + Prisma thì một hàm trả `where` là tự nhiên hơn và tái dùng được cho cả danh sách lẫn chi tiết |

## Hệ quả

- (+) Thêm vai trò mới chỉ sửa `scope.ts`; mọi trang dùng chung.
- (−) Sale vẫn xem được danh sách hội viên (để tra khách cũ khi tư vấn) nhưng chi tiết chỉ hiện đăng ký/phiếu thu do mình bán. Nếu cần chặt hơn, sửa `memberScope`.
- Việc tiếp theo (ngoài PR này): áp phạm vi cho trang buổi lớp và lịch PT khi HLV xem buổi của HLV khác.

## Truy vết

- Mã: `src/lib/scope.ts`, `src/lib/auth.ts` (`requirePageRole`), các trang `members/*`, `subscriptions/*`.
- Test: `tests/e2e.mjs` TC23 (Sale), TC25 (HLV: danh sách bị giới hạn, đổi id trên URL → 404, không mở form đăng ký).
