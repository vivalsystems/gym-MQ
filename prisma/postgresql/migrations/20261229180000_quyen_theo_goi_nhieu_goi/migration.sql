-- BR-36, BR-38 / ADR-017: quyền của từng gói (tập tự do, loại lớp nhóm), một đăng ký trực tuyến chọn được nhiều gói.
-- Chỉ thêm và chuyển dữ liệu, không xóa bản ghi nào. Đăng ký gói đã bán nhận classAccess = 'ALL' nên giữ quyền vào mọi lớp.

-- AlterTable
ALTER TABLE "Package" ADD COLUMN "classAccess" TEXT NOT NULL DEFAULT 'NONE',
ADD COLUMN "gymAccess" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Subscription" ADD COLUMN "classAccess" TEXT NOT NULL DEFAULT 'ALL',
ADD COLUMN "gymAccess" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "registrationId" INTEGER;

-- CreateTable
CREATE TABLE "OnlineRegistrationPackage" (
    "registrationId" INTEGER NOT NULL,
    "packageId" INTEGER NOT NULL,

    CONSTRAINT "OnlineRegistrationPackage_pkey" PRIMARY KEY ("registrationId","packageId")
);

-- Chuyển dữ liệu: gói khách chọn và đăng ký gói đã sinh
INSERT INTO "OnlineRegistrationPackage" ("registrationId", "packageId") SELECT "id", "packageId" FROM "OnlineRegistration";
UPDATE "Subscription" s SET "registrationId" = r."id" FROM "OnlineRegistration" r WHERE r."subscriptionId" = s."id";

-- DropForeignKey
ALTER TABLE "OnlineRegistration" DROP CONSTRAINT "OnlineRegistration_packageId_fkey";
ALTER TABLE "OnlineRegistration" DROP CONSTRAINT "OnlineRegistration_subscriptionId_fkey";

-- DropIndex
DROP INDEX "OnlineRegistration_subscriptionId_key";

-- AlterTable
ALTER TABLE "OnlineRegistration" DROP COLUMN "packageId",
DROP COLUMN "subscriptionId";

-- CreateIndex
CREATE INDEX "Subscription_registrationId_idx" ON "Subscription"("registrationId");

-- AddForeignKey
ALTER TABLE "OnlineRegistrationPackage" ADD CONSTRAINT "OnlineRegistrationPackage_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "OnlineRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OnlineRegistrationPackage" ADD CONSTRAINT "OnlineRegistrationPackage_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "OnlineRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Bản đang có dữ liệu (đã có gói tập): thêm loại lớp và gói Yoga, Kickboxing nếu chưa có. Giá là giá mẫu, sửa ở trang Gói tập.
-- CSDL mới tinh thì bỏ qua, prisma/seed.ts lo phần này.
INSERT INTO "ClassType" ("name", "description", "color")
SELECT v.name, 'Lớp ' || v.name || ' 60 phút', v.color
FROM (VALUES ('Yoga', '#16a34a'), ('Kickboxing', '#dc2626')) AS v(name, color)
WHERE EXISTS (SELECT 1 FROM "Package") AND NOT EXISTS (SELECT 1 FROM "ClassType" c WHERE lower(c."name") = lower(v.name));

INSERT INTO "Package" ("code", "name", "type", "durationDays", "price", "isActive", "gymAccess", "classAccess")
SELECT 'GOI' || to_char((SELECT coalesce(max(substr("code", 4)::int), 0) FROM "Package" WHERE "code" ~ '^GOI[0-9]+$') + v.n, 'FM9900'),
       v.name || ' 1 tháng', 'MEMBERSHIP', 30, v.price, true, false,
       (SELECT c."id"::text FROM "ClassType" c WHERE lower(c."name") = lower(v.name) LIMIT 1)
FROM (VALUES (1, 'Yoga', 500000), (2, 'Kickboxing', 600000)) AS v(n, name, price)
WHERE EXISTS (SELECT 1 FROM "Package") AND NOT EXISTS (SELECT 1 FROM "Package" p WHERE lower(p."name") = lower(v.name || ' 1 tháng'));
