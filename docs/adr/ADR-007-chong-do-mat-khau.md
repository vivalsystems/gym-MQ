# ADR-007. Chống dò mật khẩu bằng nhật ký thao tác

- Trạng thái: Chấp nhận, 21/12/2026
- Quy tắc: BR-26 (tạm khóa đăng nhập khi sai nhiều lần)

## Bối cảnh

Trước đây đăng nhập sai chỉ được ghi nhật ký (BR-19), không bị giới hạn: một máy có thể thử mật khẩu không giới hạn số lần. Mật khẩu demo `123456` làm rủi ro này rõ hơn. OWASP xếp nhóm lỗi này vào A07 (Identification and Authentication Failures).

## Quyết định

- Trước khi so mật khẩu, đếm số lần `LOGIN_FAIL` trong nhật ký thao tác (`AuditLog`) trong cửa sổ `LOGIN_LOCK_MINUTES` phút:
  - theo cặp **(tài khoản, IP)**, chỉ tính các lần sai sau lần đăng nhập đúng gần nhất: ≥ `LOGIN_MAX_FAILS` → tạm khóa;
  - theo **IP** (mọi tài khoản): ≥ `LOGIN_MAX_FAILS_PER_IP` → tạm khóa IP (chống thử một mật khẩu trên nhiều tài khoản).
- Khi bị khóa: không so mật khẩu (đoán đúng cũng không vào), ghi `LOGIN_BLOCKED` vào nhật ký, báo "thử lại sau N phút".
- Ba tham số nằm trong bảng `Setting` có mốc hiệu lực (GYM-TK-06), sửa được trên trang Tham số; migration thêm giá trị mặc định 5 lần, 20 lần, 15 phút cho CSDL đang chạy.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Khóa theo tài khoản (bất kể IP) | Kẻ xấu cố ý gõ sai 5 lần là khóa được tài khoản lễ tân đang trực: tự gây từ chối dịch vụ |
| Bộ đếm trong bộ nhớ (`rate-limit.ts` đang dùng cho trang tư vấn) | Mất khi khởi động lại máy chủ, không dùng chung được nếu chạy nhiều tiến trình. Nhật ký đã có sẵn dữ liệu, bền và kiểm tra lại được |
| Bảng riêng `LoginAttempt` | Trùng dữ liệu với `AuditLog`; thêm bảng mà không thêm thông tin |
| CAPTCHA | Cần dịch vụ ngoài; quá mức với ứng dụng nội bộ một phòng gym |

## Hệ quả

- (+) Không thêm bảng; chỉ thêm một hàm `loginBlocked` và ba tham số. Quản lý xem được các lần bị chặn trên trang Nhật ký.
- (+) Tham số đổi được theo chính sách mà không sửa code, đúng nguyên tắc không hardcode tham số.
- (−) Sau proxy ngược mà không cấu hình IP tin cậy, mọi người dùng có chung một IP → giới hạn theo IP có thể khóa nhầm. Máy chủ triển khai đã đọc IP thật qua `trusted-proxy.mjs`.
- (−) Bị khóa thì phải chờ hết cửa sổ; chưa có chức năng quản lý mở khóa (hướng phát triển).

## Truy vết

- Mã: `src/lib/services/login-guard.ts`, `src/app/login/actions.ts`, `src/lib/settings.ts`, `prisma/seed.ts`, migration `20261221130000_tham_so_dang_nhap`.
- Test: `tests/unit/thiet-ke.test.mts` (BR-26, 3 ca), `tests/e2e.mjs` TC27.
