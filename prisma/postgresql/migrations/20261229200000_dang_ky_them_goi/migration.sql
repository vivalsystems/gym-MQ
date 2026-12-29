-- BR-36: hội viên có sẵn đăng ký thêm gói trực tuyến, nên một hội viên có nhiều đăng ký
DROP INDEX "OnlineRegistration_memberId_key";
CREATE INDEX "OnlineRegistration_memberId_idx" ON "OnlineRegistration"("memberId");
