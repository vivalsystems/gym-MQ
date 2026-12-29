-- BR-33, BR-34, BR-35 / ADR-015: lịch PT cố định, yêu cầu lịch tập, trừ buổi khi vắng không báo trước.

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN "ptDurationMin" INTEGER;
ALTER TABLE "Subscription" ADD COLUMN "ptStartTime" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "ptWeekdays" TEXT;

-- CreateTable
CREATE TABLE "PtScheduleRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subscriptionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "weekdays" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "trainerId" INTEGER NOT NULL,
    "fromDate" DATETIME NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "openSubscriptionId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PtScheduleRequest_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtScheduleRequest_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtScheduleRequest_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PtScheduleTurn" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestId" INTEGER NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "side" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "proposal" TEXT,
    "note" TEXT,
    CONSTRAINT "PtScheduleTurn_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "PtScheduleRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PtSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subscriptionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "trainerId" INTEGER NOT NULL,
    "originalTrainerId" INTEGER,
    "substituteReason" TEXT,
    "startAt" DATETIME NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "noShowCharged" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    CONSTRAINT "PtSession_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_originalTrainerId_fkey" FOREIGN KEY ("originalTrainerId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PtSession" ("durationMin", "id", "memberId", "note", "originalTrainerId", "startAt", "status", "subscriptionId", "substituteReason", "trainerId") SELECT "durationMin", "id", "memberId", "note", "originalTrainerId", "startAt", "status", "subscriptionId", "substituteReason", "trainerId" FROM "PtSession";
DROP TABLE "PtSession";
ALTER TABLE "new_PtSession" RENAME TO "PtSession";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "PtScheduleRequest_openSubscriptionId_key" ON "PtScheduleRequest"("openSubscriptionId");

-- CreateIndex
CREATE INDEX "PtScheduleRequest_memberId_idx" ON "PtScheduleRequest"("memberId");

-- CreateIndex
CREATE INDEX "PtScheduleRequest_status_idx" ON "PtScheduleRequest"("status");

-- CreateIndex
CREATE INDEX "PtScheduleTurn_requestId_idx" ON "PtScheduleTurn"("requestId");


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
