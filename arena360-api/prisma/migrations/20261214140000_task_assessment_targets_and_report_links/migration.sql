ALTER TABLE "Task" ADD COLUMN "assessmentTargetUrl" TEXT;

ALTER TABLE "ProjectReport" ADD COLUMN "taskId" TEXT;
CREATE INDEX "ProjectReport_taskId_idx" ON "ProjectReport"("taskId");
ALTER TABLE "ProjectReport"
  ADD CONSTRAINT "ProjectReport_taskId_fkey"
  FOREIGN KEY ("taskId") REFERENCES "Task"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
