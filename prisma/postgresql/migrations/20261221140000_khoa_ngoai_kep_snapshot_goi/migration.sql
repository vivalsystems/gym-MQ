-- ADR-008: khóa ngoại kép (subscriptionId, memberId) cho Payment, CheckIn, PtSession; bản chụp gói trên Subscription.

-- DropForeignKey
ALTER TABLE "CheckIn" DROP CONSTRAINT "CheckIn_subscriptionId_fkey";
ALTER TABLE "Payment" DROP CONSTRAINT "Payment_subscriptionId_fkey";
ALTER TABLE "PtSession" DROP CONSTRAINT "PtSession_subscriptionId_fkey";

-- Bản chụp gói: thêm cột cho phép NULL, điền từ gói hiện tại, rồi đặt NOT NULL
ALTER TABLE "Subscription" ADD COLUMN "durationDays" INTEGER,
ADD COLUMN "packageName" TEXT,
ADD COLUMN "packageType" TEXT;
UPDATE "Subscription" s SET "packageName" = p."name", "packageType" = p."type", "durationDays" = p."durationDays"
FROM "Package" p WHERE p."id" = s."packageId";
ALTER TABLE "Subscription" ALTER COLUMN "durationDays" SET NOT NULL,
ALTER COLUMN "packageName" SET NOT NULL,
ALTER COLUMN "packageType" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_id_memberId_key" ON "Subscription"("id", "memberId");

-- AddForeignKey (dữ liệu cũ sai hội viên sẽ làm migration dừng lại: đúng ý đồ, phải sửa dữ liệu trước)
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription"("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CheckIn" ADD CONSTRAINT "CheckIn_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription"("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PtSession" ADD CONSTRAINT "PtSession_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription"("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE;
