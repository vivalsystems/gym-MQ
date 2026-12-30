-- BR-40 / ADR-019: hội viên đánh giá buổi lớp, buổi PT và người dạy. Chỉ thêm bảng mới và hai tham số, không đụng dữ liệu cũ.
-- CreateTable
CREATE TABLE "Feedback" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "bookingId" INTEGER,
    "ptSessionId" INTEGER,
    "trainerId" INTEGER NOT NULL,
    "sessionAt" TIMESTAMP(3) NOT NULL,
    "sessionRating" INTEGER NOT NULL,
    "trainerRating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Feedback_bookingId_key" ON "Feedback"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "Feedback_ptSessionId_key" ON "Feedback"("ptSessionId");

-- CreateIndex
CREATE INDEX "Feedback_trainerId_idx" ON "Feedback"("trainerId");

-- CreateIndex
CREATE INDEX "Feedback_sessionAt_idx" ON "Feedback"("sessionAt");

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "ClassBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_ptSessionId_fkey" FOREIGN KEY ("ptSessionId") REFERENCES "PtSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK: đúng một buổi, điểm từ 1 đến 5
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_mot_buoi" CHECK (("bookingId" IS NULL) <> ("ptSessionId" IS NULL));
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_diem" CHECK ("sessionRating" BETWEEN 1 AND 5 AND "trainerRating" BETWEEN 1 AND 5);

-- Tham số: chỉ thêm khi CSDL chưa có key; đổi giá trị = thêm bản ghi mới trên trang Tham số.
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'FEEDBACK_WINDOW_DAYS', '7', 'ngày', 'Số ngày sau buổi tập hội viên được gửi hoặc sửa đánh giá', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'FEEDBACK_WINDOW_DAYS');
INSERT INTO "Setting" ("key", "value", "unit", "description", "effectiveFrom")
SELECT 'FEEDBACK_MIN_MEMBERS', '3', 'hội viên', 'Số hội viên đã đánh giá tối thiểu để huấn luyện viên xem được điểm và nhận xét về mình', '2000-01-01T00:00:00.000+00:00'
WHERE NOT EXISTS (SELECT 1 FROM "Setting" WHERE "key" = 'FEEDBACK_MIN_MEMBERS');
