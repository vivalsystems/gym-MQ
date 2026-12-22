# ADR-002. Đẩy quy tắc chống trùng xuống CSDL

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-08 (không check-in hai lần khi chưa check-out), BR-23

## Bối cảnh

Khóa dòng (ADR-001) chỉ đúng khi **mọi** đường ghi đều nhớ khóa. Một hàm viết sau, một script nhập liệu, hay một lỗi lập trình là đủ phá quy tắc. Quy tắc nào CSDL tự bảo đảm được thì nên để CSDL bảo đảm: đúng với mọi đường ghi, không phụ thuộc người viết code.

## Quyết định

1. **Một lượt check-in mở mỗi hội viên mỗi ngày**: thêm cột `CheckIn.openDay` = ngày check-in (`YYYY-MM-DD`, giờ Việt Nam) khi lượt còn mở, đặt về `NULL` khi check-out; ràng buộc `UNIQUE(memberId, openDay)`. Vì `NULL` không tính trùng, một ngày vẫn có nhiều lượt **đã** check-out.
2. **CHECK trên PostgreSQL** (CSDL máy chủ): số tiền phiếu thu > 0; giá, giảm giá, thành tiền ≥ 0; ngày kết thúc ≥ ngày bắt đầu; 0 ≤ buổi đã dùng ≤ tổng buổi; giờ ra ≥ giờ vào; sức chứa lớp > 0; giờ kết thúc lớp > giờ bắt đầu; kỳ bảo lưu hợp lệ.
3. **Cập nhật có điều kiện** thay cho "đọc trạng thái rồi ghi": check-out chỉ cập nhật lượt có `checkOutAt IS NULL`; hủy/vắng buổi PT chỉ cập nhật buổi `SCHEDULED`. Số dòng bị ảnh hưởng = 0 nghĩa là người khác đã xử lý trước.
4. Đã có từ trước, giữ nguyên: `Commission.ptSessionId` UNIQUE (một buổi PT một hoa hồng), `ClassBooking(sessionId, memberId)` UNIQUE.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Cột ảo (generated column) + UNIQUE | Cú pháp cột ảo khác nhau giữa các hệ quản trị CSDL (MySQL/MariaDB, PostgreSQL, SQLite); Prisma không mô tả được. Cột thường do ứng dụng ghi chạy được trên cả SQLite (demo) và PostgreSQL (máy chủ) với **một** schema |
| Partial unique index `WHERE checkOutAt IS NULL` | Chặn cả trường hợp hôm qua quên check-out, hôm nay không vào được; khác quy tắc BR-08 hiện hành. Prisma cũng không mô tả được partial index |
| CHECK trên cả SQLite | SQLite không thêm được CHECK vào bảng đã có (phải dựng lại bảng); bản demo dựa vào tầng nghiệp vụ và `test:logic` |

## Hệ quả

- (+) Hai lớp bảo vệ độc lập. Đối chứng: tắt khóa dòng, test check-in đồng thời **vẫn xanh** nhờ UNIQUE `openDay`; test xác nhận PT vẫn xanh nhờ UNIQUE `ptSessionId`.
- (+) Lỗi trùng từ CSDL được đổi thành thông báo nghiệp vụ dễ hiểu (`isUniqueViolation` trong `checkin.ts`).
- (−) `openDay` là dữ liệu dẫn xuất từ `checkInAt`/`checkOutAt`; mọi chỗ check-in/check-out phải ghi cột này (đã gom vào `checkin.ts`). Lượt mở có từ trước migration có `openDay = NULL`, vẫn được tầng nghiệp vụ kiểm tra.
- (−) CHECK chỉ có ở PostgreSQL; Prisma không quản lý CHECK, nên migration sinh sau sẽ không xóa chúng.

## Truy vết

- Schema: `prisma/schema.prisma` (model `CheckIn`, `Payment`, `Subscription`).
- Migration: `prisma/migrations/20261221110000_rang_buoc_dong_thoi`, `prisma/postgresql/migrations/20261221110000_rang_buoc_dong_thoi` (có CHECK).
- Test: `tests/unit/thiet-ke.test.mts` ("CSDL từ chối hai lượt mở cùng ngày"), `tests/pg/tranh-chap.test.mts` ("CSDL tự chặn dữ liệu sai").
