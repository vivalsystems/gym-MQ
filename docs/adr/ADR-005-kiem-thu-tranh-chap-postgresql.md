# ADR-005. Kiểm thử tranh chấp trên PostgreSQL trong CI

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-23, BR-24

## Bối cảnh

Trước đây mọi test chạy trên SQLite. SQLite tuần tự hóa mọi transaction ghi, nên các lỗi ở ADR-001/003 **không thể** lộ ra trong test, dù máy chủ thật chạy PostgreSQL. Test đơn luồng xanh không chứng minh được hệ thống đúng khi nhiều người thao tác cùng lúc.

## Quyết định

- Bộ test `tests/pg/tranh-chap.test.mts` (`npm run test:pg`): mỗi kịch bản bắn 8 yêu cầu **cùng lúc** (`Promise.allSettled`) qua pool nhiều kết nối PostgreSQL, rồi khẳng định trạng thái cuối:
  1. 8 lễ tân check-in một hội viên → 1 lượt mở; check-out 3 lần → ghi 1 lần.
  2. 8 lần thu 200.000 đ cho công nợ 600.000 đ → đúng 3 phiếu, đúng 3 hoa hồng.
  3. 8 lần gửi cùng khóa → 1 phiếu, 8 phản hồi cùng một phiếu.
  4. 8 phiếu thu của 8 đăng ký khác nhau → đủ 8 phiếu, mã không trùng.
  5. 8 hội viên tranh 3 chỗ lớp → đúng 3 lượt đặt.
  6. 4 người cùng xác nhận một buổi PT → trừ 1 buổi, 1 hoa hồng.
  7. Ghi thẳng dữ liệu sai vào CSDL → CHECK/UNIQUE từ chối.
- CI có job `postgres` (dịch vụ `postgres:16`): chạy `test:pg`, build, migration + seed, và toàn bộ e2e **trên PostgreSQL**. Job SQLite cũ giữ nguyên cho bản demo.
- **Đối chứng** (làm thủ công khi viết ADR): tắt `lockRow`/`lockName` → test 2, 3, 4, 5 đỏ; test 1 và 6 vẫn xanh nhờ ràng buộc CSDL (ADR-002). Test có giá trị vì nó **đỏ khi thiếu cơ chế**.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Tiến trình riêng cho mỗi yêu cầu (như FitCore dùng worker PHP) | PHP mỗi request một tiến trình nên bắt buộc làm vậy; Node.js bất đồng bộ + pool kết nối đã tạo được tranh chấp thật trên nhiều kết nối, đơn giản hơn |
| Chạy test:logic trên PostgreSQL | Không thêm khả năng phát hiện lỗi tranh chấp; e2e trên PostgreSQL đã phủ đường chạy thật |

## Hệ quả

- (+) Mỗi PR đều chứng minh lại BR-23/24 trên CSDL thật của máy chủ.
- (−) CI lâu hơn khoảng 3–4 phút (job chạy song song với job SQLite).
- Chạy tại máy: cần PostgreSQL; đặt `DATABASE_URL` (để Prisma Client sinh cho PostgreSQL) và `TEST_PG_URL` rồi `npm run test:pg`. Không đặt `TEST_PG_URL` thì bộ test tự bỏ qua.

## Truy vết

- `tests/pg/tranh-chap.test.mts`, `tests/unit/helpers.mts` (`setupPgDb`), `.github/workflows/ci.yml` (job `postgres`).
