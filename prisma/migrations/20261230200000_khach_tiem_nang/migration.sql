-- BR-41 / ADR-020: khách tiềm năng, người đã hỏi giá mà chưa mua. Chỉ thêm bảng, không đổi bảng đang có.

-- CreateTable
CREATE TABLE "Prospect" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "fullName" TEXT,
    "phone" TEXT,
    "openPhone" TEXT,
    "packageId" INTEGER,
    "note" TEXT,
    "consentAt" DATETIME NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "nextCallAt" DATETIME,
    "lostReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    "memberId" INTEGER,
    "subscriptionId" INTEGER,
    CONSTRAINT "Prospect_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Prospect_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Prospect_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Prospect_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProspectCall" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "prospectId" INTEGER NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorName" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "nextCallAt" DATETIME,
    "note" TEXT,
    CONSTRAINT "ProspectCall_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_openPhone_key" ON "Prospect"("openPhone");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_subscriptionId_key" ON "Prospect"("subscriptionId");

-- CreateIndex
CREATE INDEX "Prospect_ownerId_status_idx" ON "Prospect"("ownerId", "status");

-- CreateIndex
CREATE INDEX "Prospect_status_nextCallAt_idx" ON "Prospect"("status", "nextCallAt");

-- CreateIndex
CREATE INDEX "ProspectCall_prospectId_idx" ON "ProspectCall"("prospectId");

