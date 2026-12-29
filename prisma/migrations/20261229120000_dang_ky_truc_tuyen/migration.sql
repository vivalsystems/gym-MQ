-- BR-36, BR-37 / ADR-016: đăng ký hội viên trực tuyến, phiếu thu giả định (Payment.method = 'ASSUMED', không đổi cấu trúc bảng Payment).

-- CreateTable
CREATE TABLE "OnlineRegistration" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fullName" TEXT,
    "phone" TEXT,
    "packageId" INTEGER NOT NULL,
    "weekdays" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "note" TEXT,
    "consentAt" DATETIME NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "openPhone" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" DATETIME,
    "handledBy" TEXT,
    "rejectReason" TEXT,
    "memberId" INTEGER,
    "subscriptionId" INTEGER,
    CONSTRAINT "OnlineRegistration_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OnlineRegistration_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "OnlineRegistration_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_openPhone_key" ON "OnlineRegistration"("openPhone");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_memberId_key" ON "OnlineRegistration"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_subscriptionId_key" ON "OnlineRegistration"("subscriptionId");

-- CreateIndex
CREATE INDEX "OnlineRegistration_status_idx" ON "OnlineRegistration"("status");

