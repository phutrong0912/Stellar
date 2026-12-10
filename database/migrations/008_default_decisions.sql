ALTER TABLE "Account" ADD COLUMN "riskManager" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "SampleDefaultDecision" (
  "requestId" TEXT NOT NULL PRIMARY KEY,
  "reviewedById" TEXT NOT NULL,
  "reviewVersion" INTEGER NOT NULL,
  "reviewedAt" DATETIME NOT NULL,
  "reviewNote" TEXT NOT NULL,
  "confirmedById" TEXT,
  "confirmedAt" DATETIME,
  "confirmationNote" TEXT,
  "confirmedPrincipal" INTEGER,
  "confirmedOverdueDays" INTEGER,
  CONSTRAINT "SampleDefaultDecision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SampleLoanRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SampleDefaultDecision_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SampleDefaultDecision_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
