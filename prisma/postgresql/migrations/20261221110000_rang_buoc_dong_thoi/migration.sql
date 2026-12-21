-- BR-23, BR-24: ràng buộc chống ghi trùng khi thao tác đồng thời và khóa chống gửi lặp (docs/adr/ADR-002, ADR-003).

-- AlterTable
ALTER TABLE "CheckIn" ADD COLUMN     "openDay" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "requestKey" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "requestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CheckIn_memberId_openDay_key" ON "CheckIn"("memberId", "openDay");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_requestKey_key" ON "Subscription"("requestKey");


-- Ràng buộc CHECK (chỉ PostgreSQL - CSDL máy chủ). Prisma không mô tả được CHECK trong schema và
-- không xóa chúng khi sinh migration sau. SQLite (bản demo) không thêm được CHECK vào bảng đã có;
-- ở đó tầng nghiệp vụ kiểm tra và test:logic xác nhận. Xem docs/adr/ADR-002.
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_money_nonneg" CHECK ("listPrice" >= 0 AND "discount" >= 0 AND "finalAmount" >= 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_dates_order" CHECK ("endDate" >= "startDate");
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_sessions_range" CHECK ("sessionsUsed" >= 0 AND ("sessionsTotal" IS NULL OR "sessionsUsed" <= "sessionsTotal"));
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_checkout_after_checkin" CHECK ("checkOutAt" IS NULL OR "checkOutAt" >= "checkInAt");
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_capacity_positive" CHECK ("capacity" > 0);
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_time_order" CHECK ("endAt" > "startAt");
ALTER TABLE "SubscriptionFreeze" ADD CONSTRAINT "SubscriptionFreeze_range" CHECK ("days" > 0 AND "toDate" >= "fromDate");
