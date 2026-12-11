ALTER TABLE "TestnetEscrow" ADD COLUMN "settledAt" DATETIME;
ALTER TABLE "TestnetEscrow" ADD COLUMN "pendingInstallment" INTEGER;

CREATE TABLE "TestnetInstallment" (
  "requestId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "principal" INTEGER NOT NULL,
  "interest" INTEGER NOT NULL,
  "paidAt" DATETIME,
  "transactionHash" TEXT,
  PRIMARY KEY ("requestId", "number"),
  CONSTRAINT "TestnetInstallment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TestnetEscrow"("requestId") ON DELETE CASCADE ON UPDATE CASCADE
);
