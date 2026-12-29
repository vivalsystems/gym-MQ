-- BR-36 / ADR-016: khách tự đặt mật khẩu cổng ngay khi đăng ký trực tuyến. Đăng ký chờ có từ trước để NULL, duyệt thì cấp mã kích hoạt.
ALTER TABLE "OnlineRegistration" ADD COLUMN "passwordHash" TEXT;
