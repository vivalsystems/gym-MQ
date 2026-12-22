-- BR-28, BR-31, BR-32 / ADR-011: tài khoản cổng hội viên và tham số của cổng.

-- CreateTable
CREATE TABLE "MemberAccount" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "passwordHash" TEXT,
    "activationHash" TEXT,
    "activationExpiresAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sessionVersion" INTEGER NOT NULL DEFAULT 1,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemberAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MemberAccount_memberId_key" ON "MemberAccount"("memberId");

-- AddForeignKey
ALTER TABLE "MemberAccount" ADD CONSTRAINT "MemberAccount_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK (chỉ PostgreSQL, như ADR-002): có mã kích hoạt thì phải có hạn dùng
ALTER TABLE "MemberAccount" ADD CONSTRAINT "MemberAccount_kich_hoat_chk"
  CHECK (("activationHash" IS NULL) = ("activationExpiresAt" IS NULL));

-- Tham số (GYM-TK-06): chỉ thêm khi CSDL chưa có key; hiệu lực từ 01/01/2000 để áp dụng ngay cho CSDL đang chạy.
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'PORTAL_ACTIVATION_HOURS', '48', 'giờ', 'Thời hạn của mã kích hoạt cổng hội viên', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'PORTAL_ACTIVATION_HOURS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'QR_TTL_SECONDS', '60', 'giây', 'Thời hạn của một mã QR check-in trên cổng hội viên', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'QR_TTL_SECONDS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'SELF_BOOKING_DAYS_AHEAD', '7', 'ngày', 'Hội viên tự đặt lớp trước tối đa bao nhiêu ngày', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'SELF_BOOKING_DAYS_AHEAD');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'SELF_CANCEL_HOURS', '2', 'giờ', 'Hội viên tự hủy chỗ muộn nhất trước giờ lớp bắt đầu', TIMESTAMP '2000-01-01 00:00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'SELF_CANCEL_HOURS');
