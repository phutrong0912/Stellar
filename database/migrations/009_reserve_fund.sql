CREATE TABLE "SampleReserveFund" (
  "id" INTEGER NOT NULL PRIMARY KEY,
  "balance" INTEGER NOT NULL CHECK ("balance" >= 0)
);

CREATE TABLE "SampleReserveBatch" (
  "month" TEXT NOT NULL PRIMARY KEY,
  "paidAt" DATETIME NOT NULL,
  "paidById" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "balanceBefore" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL
);

CREATE TABLE "SampleReserveClaim" (
  "requestId" TEXT NOT NULL PRIMARY KEY REFERENCES "SampleLoanRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "month" TEXT NOT NULL,
  "approvedAt" DATETIME NOT NULL,
  "approvedById" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "approvedPrincipal" INTEGER NOT NULL,
  "paidAmount" INTEGER,
  "principalAtPayout" INTEGER,
  "batchMonth" TEXT REFERENCES "SampleReserveBatch"("month") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SampleReserveClaim_month_batchMonth_idx" ON "SampleReserveClaim"("month", "batchMonth");
