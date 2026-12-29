-- BR-33, BR-34, BR-35 / ADR-015: lịch PT cố định, yêu cầu lịch tập, trừ buổi khi vắng không báo trước.

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "ptDurationMin" INTEGER,
ADD COLUMN     "ptStartTime" TEXT,
ADD COLUMN     "ptWeekdays" TEXT;

-- AlterTable
ALTER TABLE "PtSession" ADD COLUMN     "noShowCharged" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PtScheduleRequest" (
    "id" SERIAL NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "weekdays" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "trainerId" INTEGER NOT NULL,
    "fromDate" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "openSubscriptionId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PtScheduleRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PtScheduleTurn" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "side" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "proposal" TEXT,
    "note" TEXT,

    CONSTRAINT "PtScheduleTurn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PtScheduleRequest_openSubscriptionId_key" ON "PtScheduleRequest"("openSubscriptionId");

-- CreateIndex
CREATE INDEX "PtScheduleRequest_memberId_idx" ON "PtScheduleRequest"("memberId");

-- CreateIndex
CREATE INDEX "PtScheduleRequest_status_idx" ON "PtScheduleRequest"("status");

-- CreateIndex
CREATE INDEX "PtScheduleTurn_requestId_idx" ON "PtScheduleTurn"("requestId");

-- AddForeignKey
ALTER TABLE "PtScheduleRequest" ADD CONSTRAINT "PtScheduleRequest_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription"("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtScheduleRequest" ADD CONSTRAINT "PtScheduleRequest_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtScheduleRequest" ADD CONSTRAINT "PtScheduleRequest_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtScheduleTurn" ADD CONSTRAINT "PtScheduleTurn_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "PtScheduleRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Tham số BR-35 (vắng buổi PT). Chỉ thêm khi CSDL chưa có key; hiệu lực từ 01/01/2000 để áp dụng cho mọi CSDL đang chạy.
-- Buổi đã đánh dấu Vắng trước khi nâng bản giữ nguyên, không bị trừ (noShowCharged = false).
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'PT_ABSENCE_NOTICE_HOURS', '12', 'giờ', 'Hội viên báo nghỉ buổi PT trước giờ tập ít nhất bao nhiêu giờ thì không bị trừ buổi', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'PT_ABSENCE_NOTICE_HOURS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'PT_NO_SHOW_CHARGE', '1', '1 = có, 0 = không', 'Hội viên vắng buổi PT không báo trước thì trừ một buổi của gói', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'PT_NO_SHOW_CHARGE');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'PT_NO_SHOW_COMMISSION_SHARE', '1', 'tỷ lệ', 'Phần hoa hồng PT được hưởng cho buổi hội viên vắng bị trừ (1 = đủ như buổi dạy, 0.5 = một nửa, 0 = không)', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'PT_NO_SHOW_COMMISSION_SHARE');
