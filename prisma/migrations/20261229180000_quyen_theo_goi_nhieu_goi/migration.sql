-- BR-36, BR-38 / ADR-017: quyền của từng gói (tập tự do, loại lớp nhóm), một đăng ký trực tuyến chọn được nhiều gói.
-- Chỉ thêm và chuyển dữ liệu, không xóa bản ghi nào. Đăng ký gói đã bán nhận classAccess = 'ALL' nên giữ quyền vào mọi lớp.

-- AlterTable
ALTER TABLE "Package" ADD COLUMN "gymAccess" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Package" ADD COLUMN "classAccess" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Subscription" ADD COLUMN "gymAccess" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Subscription" ADD COLUMN "classAccess" TEXT NOT NULL DEFAULT 'ALL';
ALTER TABLE "Subscription" ADD COLUMN "registrationId" INTEGER REFERENCES "OnlineRegistration" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Subscription_registrationId_idx" ON "Subscription"("registrationId");

-- CreateTable
CREATE TABLE "OnlineRegistrationPackage" (
    "registrationId" INTEGER NOT NULL,
    "packageId" INTEGER NOT NULL,

    PRIMARY KEY ("registrationId", "packageId"),
    CONSTRAINT "OnlineRegistrationPackage_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "OnlineRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OnlineRegistrationPackage_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Bỏ hai cột một-gói của OnlineRegistration. Tắt khóa ngoại trước để DROP TABLE không kéo theo dòng con.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

-- Chuyển dữ liệu: gói khách chọn và đăng ký gói đã sinh
INSERT INTO "OnlineRegistrationPackage" ("registrationId", "packageId") SELECT "id", "packageId" FROM "OnlineRegistration";
UPDATE "Subscription" SET "registrationId" = (SELECT r."id" FROM "OnlineRegistration" r WHERE r."subscriptionId" = "Subscription"."id")
WHERE "id" IN (SELECT "subscriptionId" FROM "OnlineRegistration" WHERE "subscriptionId" IS NOT NULL);

-- RedefineTables
CREATE TABLE "new_OnlineRegistration" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fullName" TEXT,
    "phone" TEXT,
    "weekdays" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "note" TEXT,
    "consentAt" DATETIME NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "passwordHash" TEXT,
    "openPhone" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" DATETIME,
    "handledBy" TEXT,
    "rejectReason" TEXT,
    "memberId" INTEGER,
    CONSTRAINT "OnlineRegistration_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_OnlineRegistration" ("consentAt", "consentVersion", "createdAt", "fullName", "handledAt", "handledBy", "id", "memberId", "note", "openPhone", "passwordHash", "phone", "rejectReason", "startTime", "status", "weekdays") SELECT "consentAt", "consentVersion", "createdAt", "fullName", "handledAt", "handledBy", "id", "memberId", "note", "openPhone", "passwordHash", "phone", "rejectReason", "startTime", "status", "weekdays" FROM "OnlineRegistration";
DROP TABLE "OnlineRegistration";
ALTER TABLE "new_OnlineRegistration" RENAME TO "OnlineRegistration";
CREATE UNIQUE INDEX "OnlineRegistration_openPhone_key" ON "OnlineRegistration"("openPhone");
CREATE UNIQUE INDEX "OnlineRegistration_memberId_key" ON "OnlineRegistration"("memberId");
CREATE INDEX "OnlineRegistration_status_idx" ON "OnlineRegistration"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Bản đang có dữ liệu (đã có gói tập): thêm loại lớp và gói Yoga, Kickboxing nếu chưa có. Giá là giá mẫu, sửa ở trang Gói tập.
-- CSDL mới tinh thì bỏ qua, prisma/seed.ts lo phần này.
INSERT INTO "ClassType" ("name", "description", "color")
SELECT v.name, 'Lớp ' || v.name || ' 60 phút', v.color
FROM (SELECT 'Yoga' AS name, '#16a34a' AS color UNION ALL SELECT 'Kickboxing', '#dc2626') v
WHERE EXISTS (SELECT 1 FROM "Package") AND NOT EXISTS (SELECT 1 FROM "ClassType" c WHERE lower(c."name") = lower(v.name));

INSERT INTO "Package" ("code", "name", "type", "durationDays", "price", "isActive", "gymAccess", "classAccess")
SELECT 'GOI' || printf('%02d', (SELECT coalesce(max(CAST(substr("code", 4) AS INTEGER)), 0) FROM "Package" WHERE "code" GLOB 'GOI[0-9]*') + v.n),
       v.name || ' 1 tháng', 'MEMBERSHIP', 30, v.price, true, false,
       (SELECT CAST(c."id" AS TEXT) FROM "ClassType" c WHERE lower(c."name") = lower(v.name) LIMIT 1)
FROM (SELECT 1 AS n, 'Yoga' AS name, 500000 AS price UNION ALL SELECT 2, 'Kickboxing', 600000) v
WHERE EXISTS (SELECT 1 FROM "Package") AND NOT EXISTS (SELECT 1 FROM "Package" p WHERE lower(p."name") = lower(v.name || ' 1 tháng'));
