CREATE TABLE "SamplePrepaymentRevision" (
  "requestId" TEXT NOT NULL REFERENCES "SampleLoanRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "version" INTEGER NOT NULL,
  "clientRequestId" TEXT,
  "scheduleData" TEXT NOT NULL,
  "paymentData" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("requestId", "version")
);
CREATE UNIQUE INDEX "SamplePrepaymentRevision_requestId_clientRequestId_key"
ON "SamplePrepaymentRevision" ("requestId", "clientRequestId");
