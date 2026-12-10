CREATE TABLE "SampleRestructureProposal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "requestId" TEXT NOT NULL REFERENCES "SampleLoanRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "clientRequestId" TEXT NOT NULL,
  "activeKey" TEXT,
  "ledgerFingerprint" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "scheduleBefore" TEXT NOT NULL,
  "scheduleProposed" TEXT NOT NULL,
  "historyAtProposal" TEXT NOT NULL,
  "historyAtApplication" TEXT,
  "proposedAt" DATETIME NOT NULL,
  "borrowerConfirmedAt" DATETIME,
  "lenderConfirmedAt" DATETIME,
  "managerConfirmedAt" DATETIME,
  "managerAccountId" TEXT,
  "appliedAt" DATETIME,
  "appliedRevision" INTEGER,
  "supersededAt" DATETIME
);
CREATE UNIQUE INDEX "SampleRestructureProposal_activeKey_key" ON "SampleRestructureProposal"("activeKey");
CREATE UNIQUE INDEX "SampleRestructureProposal_requestId_clientRequestId_key" ON "SampleRestructureProposal"("requestId","clientRequestId");
CREATE UNIQUE INDEX "SampleRestructureProposal_requestId_appliedRevision_key" ON "SampleRestructureProposal"("requestId","appliedRevision");
CREATE INDEX "SampleRestructureProposal_requestId_proposedAt_idx" ON "SampleRestructureProposal"("requestId","proposedAt");
