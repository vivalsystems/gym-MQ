-- BR-41 / ADR-020: khách tiềm năng, người đã hỏi giá mà chưa mua. Chỉ thêm bảng, không đổi bảng đang có.

-- CreateTable
CREATE TABLE "Prospect" (
    "id" SERIAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "fullName" TEXT,
    "phone" TEXT,
    "openPhone" TEXT,
    "packageId" INTEGER,
    "note" TEXT,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "nextCallAt" TIMESTAMP(3),
    "lostReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "memberId" INTEGER,
    "subscriptionId" INTEGER,

    CONSTRAINT "Prospect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProspectCall" (
    "id" SERIAL NOT NULL,
    "prospectId" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorName" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "nextCallAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "ProspectCall_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProspectCall" ADD CONSTRAINT "ProspectCall_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- CHECK (chỉ PostgreSQL, như ADR-002): còn chăm thì phải có tên, số điện thoại và giữ chỗ số đó; không mua thì không còn dữ liệu cá nhân
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_open_info"
  CHECK ("status" NOT IN ('OPEN', 'AGREED') OR ("fullName" IS NOT NULL AND "phone" IS NOT NULL AND "openPhone" IS NOT NULL AND "openPhone" = "phone"));
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_lost_erased"
  CHECK ("status" <> 'LOST' OR ("fullName" IS NULL AND "phone" IS NULL AND "openPhone" IS NULL AND "note" IS NULL));
