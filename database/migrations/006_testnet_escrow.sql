ALTER TABLE "SampleLoanRequest" ADD COLUMN "settlementMode" TEXT NOT NULL DEFAULT 'MOCK';

CREATE TABLE "TestnetEscrow" (
  "requestId" TEXT NOT NULL PRIMARY KEY,
  "loanKey" TEXT NOT NULL,
  "contractId" TEXT NOT NULL,
  "lenderCaseId" TEXT NOT NULL,
  "lenderAddress" TEXT NOT NULL,
  "borrowerAddress" TEXT NOT NULL,
  "offerHash" TEXT NOT NULL,
  "fundedAt" DATETIME,
  "acceptUntil" DATETIME,
  "disbursedAt" DATETIME,
  "refundedAt" DATETIME,
  "fundHash" TEXT,
  "disburseHash" TEXT,
  "refundHash" TEXT,
  "pendingHash" TEXT,
  "pendingAction" TEXT,
  "pendingUntil" DATETIME,
  CONSTRAINT "TestnetEscrow_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SampleLoanRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TestnetEscrow_lenderCaseId_fkey" FOREIGN KEY ("lenderCaseId") REFERENCES "SampleIntakeCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TestnetEscrow_loanKey_key" ON "TestnetEscrow"("loanKey");
CREATE INDEX "TestnetEscrow_lenderCaseId_idx" ON "TestnetEscrow"("lenderCaseId");
