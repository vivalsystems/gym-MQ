-- BR-27 / ADR-010: dạy thay. Lưu HLV gốc và lý do đổi trên buổi lớp, buổi PT.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ClassSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "classTypeId" INTEGER NOT NULL,
    "trainerId" INTEGER NOT NULL,
    "originalTrainerId" INTEGER,
    "substituteReason" TEXT,
    "room" TEXT NOT NULL,
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    CONSTRAINT "ClassSession_classTypeId_fkey" FOREIGN KEY ("classTypeId") REFERENCES "ClassType" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ClassSession_originalTrainerId_fkey" FOREIGN KEY ("originalTrainerId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ClassSession" ("capacity", "classTypeId", "endAt", "id", "room", "startAt", "status", "trainerId") SELECT "capacity", "classTypeId", "endAt", "id", "room", "startAt", "status", "trainerId" FROM "ClassSession";
DROP TABLE "ClassSession";
ALTER TABLE "new_ClassSession" RENAME TO "ClassSession";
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
    "note" TEXT,
    CONSTRAINT "PtSession_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_originalTrainerId_fkey" FOREIGN KEY ("originalTrainerId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PtSession" ("durationMin", "id", "memberId", "note", "startAt", "status", "subscriptionId", "trainerId") SELECT "durationMin", "id", "memberId", "note", "startAt", "status", "subscriptionId", "trainerId" FROM "PtSession";
DROP TABLE "PtSession";
ALTER TABLE "new_PtSession" RENAME TO "PtSession";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

