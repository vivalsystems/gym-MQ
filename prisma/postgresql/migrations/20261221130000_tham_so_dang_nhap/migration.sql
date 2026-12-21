-- BR-26: tham số chống dò mật khẩu (docs/adr/ADR-007). Chỉ thêm khi CSDL chưa có key (máy đã seed lại thì seed tự tạo).
-- Hiệu lực từ 01/01/2000 để áp dụng ngay cho mọi CSDL đang chạy; đổi giá trị = thêm bản ghi mới trên trang Tham số.
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'LOGIN_MAX_FAILS', '5', 'lần', 'Số lần đăng nhập sai liên tiếp của một tài khoản từ một IP trước khi tạm khóa', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'LOGIN_MAX_FAILS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'LOGIN_MAX_FAILS_PER_IP', '20', 'lần', 'Số lần đăng nhập sai từ một IP (mọi tài khoản) trước khi tạm khóa IP', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'LOGIN_MAX_FAILS_PER_IP');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'LOGIN_LOCK_MINUTES', '15', 'phút', 'Cửa sổ đếm và thời gian tạm khóa đăng nhập', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'LOGIN_LOCK_MINUTES');
