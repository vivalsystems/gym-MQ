-- BR-36, BR-37 / ADR-016: đăng ký hội viên trực tuyến, phiếu thu giả định (Payment.method = 'ASSUMED', không đổi cấu trúc bảng Payment).

-- CreateTable
CREATE TABLE "OnlineRegistration" (
    "id" SERIAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fullName" TEXT,
    "phone" TEXT,
    "packageId" INTEGER NOT NULL,
    "weekdays" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "note" TEXT,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "openPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),
    "handledBy" TEXT,
    "rejectReason" TEXT,
    "memberId" INTEGER,
    "subscriptionId" INTEGER,

    CONSTRAINT "OnlineRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_openPhone_key" ON "OnlineRegistration"("openPhone");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_memberId_key" ON "OnlineRegistration"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineRegistration_subscriptionId_key" ON "OnlineRegistration"("subscriptionId");

-- CreateIndex
CREATE INDEX "OnlineRegistration_status_idx" ON "OnlineRegistration"("status");

-- AddForeignKey
ALTER TABLE "OnlineRegistration" ADD CONSTRAINT "OnlineRegistration_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlineRegistration" ADD CONSTRAINT "OnlineRegistration_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlineRegistration" ADD CONSTRAINT "OnlineRegistration_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

