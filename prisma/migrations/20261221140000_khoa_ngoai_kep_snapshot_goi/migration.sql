-- ADR-008: khóa ngoại kép (subscriptionId, memberId) cho Payment, CheckIn, PtSession; bản chụp gói trên Subscription.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CheckIn" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "memberId" INTEGER NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "checkInAt" DATETIME NOT NULL,
    "checkOutAt" DATETIME,
    "openDay" TEXT,
    CONSTRAINT "CheckIn_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CheckIn_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_CheckIn" ("checkInAt", "checkOutAt", "id", "memberId", "openDay", "subscriptionId") SELECT "checkInAt", "checkOutAt", "id", "memberId", "openDay", "subscriptionId" FROM "CheckIn";
DROP TABLE "CheckIn";
ALTER TABLE "new_CheckIn" RENAME TO "CheckIn";
CREATE UNIQUE INDEX "CheckIn_memberId_openDay_key" ON "CheckIn"("memberId", "openDay");
CREATE TABLE "new_Payment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "paidAt" DATETIME NOT NULL,
    "receivedById" INTEGER,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "voidReason" TEXT,
    "voidedAt" DATETIME,
    "requestKey" TEXT,
    CONSTRAINT "Payment_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Payment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Payment_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Payment" ("amount", "code", "id", "memberId", "method", "note", "paidAt", "receivedById", "requestKey", "status", "subscriptionId", "voidReason", "voidedAt") SELECT "amount", "code", "id", "memberId", "method", "note", "paidAt", "receivedById", "requestKey", "status", "subscriptionId", "voidReason", "voidedAt" FROM "Payment";
DROP TABLE "Payment";
ALTER TABLE "new_Payment" RENAME TO "Payment";
CREATE UNIQUE INDEX "Payment_code_key" ON "Payment"("code");
CREATE UNIQUE INDEX "Payment_requestKey_key" ON "Payment"("requestKey");
CREATE TABLE "new_PtSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subscriptionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "trainerId" INTEGER NOT NULL,
    "startAt" DATETIME NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "note" TEXT,
    CONSTRAINT "PtSession_subscriptionId_memberId_fkey" FOREIGN KEY ("subscriptionId", "memberId") REFERENCES "Subscription" ("id", "memberId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PtSession_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_PtSession" ("durationMin", "id", "memberId", "note", "startAt", "status", "subscriptionId", "trainerId") SELECT "durationMin", "id", "memberId", "note", "startAt", "status", "subscriptionId", "trainerId" FROM "PtSession";
DROP TABLE "PtSession";
ALTER TABLE "new_PtSession" RENAME TO "PtSession";
CREATE TABLE "new_Subscription" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "memberId" INTEGER NOT NULL,
    "packageId" INTEGER NOT NULL,
    "packageName" TEXT NOT NULL,
    "packageType" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "sessionsTotal" INTEGER,
    "sessionsUsed" INTEGER NOT NULL DEFAULT 0,
    "listPrice" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "finalAmount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "saleEmployeeId" INTEGER,
    "trainerId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestKey" TEXT,
    CONSTRAINT "Subscription_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Subscription_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Subscription_saleEmployeeId_fkey" FOREIGN KEY ("saleEmployeeId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Subscription_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- Điền bản chụp gói cho đăng ký đã có từ thông tin gói hiện tại (tốt nhất có thể với dữ liệu cũ)
INSERT INTO "new_Subscription" ("code", "createdAt", "discount", "endDate", "finalAmount", "id", "listPrice", "memberId", "packageId", "packageName", "packageType", "durationDays", "requestKey", "saleEmployeeId", "sessionsTotal", "sessionsUsed", "startDate", "status", "trainerId") SELECT s."code", s."createdAt", s."discount", s."endDate", s."finalAmount", s."id", s."listPrice", s."memberId", s."packageId", p."name", p."type", p."durationDays", s."requestKey", s."saleEmployeeId", s."sessionsTotal", s."sessionsUsed", s."startDate", s."status", s."trainerId" FROM "Subscription" s JOIN "Package" p ON p."id" = s."packageId";
DROP TABLE "Subscription";
ALTER TABLE "new_Subscription" RENAME TO "Subscription";
CREATE UNIQUE INDEX "Subscription_code_key" ON "Subscription"("code");
CREATE UNIQUE INDEX "Subscription_requestKey_key" ON "Subscription"("requestKey");
CREATE UNIQUE INDEX "Subscription_id_memberId_key" ON "Subscription"("id", "memberId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

