-- BR-27 / ADR-010: dạy thay. Lưu HLV gốc và lý do đổi trên buổi lớp, buổi PT.

-- AlterTable
ALTER TABLE "ClassSession" ADD COLUMN     "originalTrainerId" INTEGER,
ADD COLUMN     "substituteReason" TEXT;

-- AlterTable
ALTER TABLE "PtSession" ADD COLUMN     "originalTrainerId" INTEGER,
ADD COLUMN     "substituteReason" TEXT;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_originalTrainerId_fkey" FOREIGN KEY ("originalTrainerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtSession" ADD CONSTRAINT "PtSession_originalTrainerId_fkey" FOREIGN KEY ("originalTrainerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK (chỉ PostgreSQL, như ADR-002): đã ghi HLV gốc thì HLV hiện tại phải khác HLV gốc
-- (đổi về đúng HLV gốc thì xóa dấu dạy thay) và phải có lý do.
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_day_thay_chk"
  CHECK ("originalTrainerId" IS NULL OR ("originalTrainerId" <> "trainerId" AND "substituteReason" IS NOT NULL));
ALTER TABLE "PtSession" ADD CONSTRAINT "PtSession_day_thay_chk"
  CHECK ("originalTrainerId" IS NULL OR ("originalTrainerId" <> "trainerId" AND "substituteReason" IS NOT NULL));
