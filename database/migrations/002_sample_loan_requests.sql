-- CreateTable
CREATE TABLE "SampleLoanRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "borrowerCaseId" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "activeBorrowerKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "purpose" TEXT NOT NULL,
    "principal" INTEGER NOT NULL,
    "termMonths" INTEGER NOT NULL,
    "annualRateBps" INTEGER NOT NULL,
    "publishedAt" DATETIME,
    "fundingDeadline" DATETIME,
    "reservedByCaseId" TEXT,
    "reservedAt" DATETIME,
    "reservationDeadline" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SampleLoanRequest_borrowerCaseId_fkey" FOREIGN KEY ("borrowerCaseId") REFERENCES "SampleIntakeCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SampleLoanRequest_reservedByCaseId_fkey" FOREIGN KEY ("reservedByCaseId") REFERENCES "SampleIntakeCase" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "SampleLoanRequest_activeBorrowerKey_key" ON "SampleLoanRequest"("activeBorrowerKey");

-- CreateIndex
CREATE INDEX "SampleLoanRequest_status_fundingDeadline_idx" ON "SampleLoanRequest"("status", "fundingDeadline");

-- CreateIndex
CREATE UNIQUE INDEX "SampleLoanRequest_borrowerCaseId_clientRequestId_key" ON "SampleLoanRequest"("borrowerCaseId", "clientRequestId");
