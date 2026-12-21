-- BR-23, BR-24: ràng buộc chống ghi trùng khi thao tác đồng thời và khóa chống gửi lặp (docs/adr/ADR-002, ADR-003).

-- AlterTable
ALTER TABLE "CheckIn" ADD COLUMN "openDay" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "requestKey" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN "requestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CheckIn_memberId_openDay_key" ON "CheckIn"("memberId", "openDay");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_requestKey_key" ON "Subscription"("requestKey");

