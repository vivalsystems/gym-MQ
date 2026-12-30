-- BR-39 / ADR-018: tin hội viên gửi phòng gym, lễ tân trả lời.

-- CreateTable
CREATE TABLE "ContactThread" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "memberId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "waitingSince" DATETIME,
    "memberUnread" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ContactThread_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "threadId" INTEGER NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "side" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    CONSTRAINT "ContactMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "ContactThread" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ContactThread_memberId_idx" ON "ContactThread"("memberId");

-- CreateIndex
CREATE INDEX "ContactThread_waitingSince_idx" ON "ContactThread"("waitingSince");

-- CreateIndex
CREATE INDEX "ContactMessage_threadId_idx" ON "ContactMessage"("threadId");

