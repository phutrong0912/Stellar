-- CreateTable
CREATE TABLE "SampleFundingWallet" (
    "applicantId" TEXT NOT NULL PRIMARY KEY,
    "available" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "SampleLoanFunding" (
    "requestId" TEXT NOT NULL PRIMARY KEY,
    "lenderCaseId" TEXT NOT NULL,
    "lenderApplicantId" TEXT NOT NULL,
    "principal" INTEGER NOT NULL,
    "fundedAt" DATETIME NOT NULL,
    "confirmationDeadline" DATETIME NOT NULL,
    "refundedAt" DATETIME,
    CONSTRAINT "SampleLoanFunding_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SampleLoanRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SampleLoanFunding_lenderCaseId_fkey" FOREIGN KEY ("lenderCaseId") REFERENCES "SampleIntakeCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SampleLoanFunding_lenderApplicantId_fkey" FOREIGN KEY ("lenderApplicantId") REFERENCES "SampleFundingWallet" ("applicantId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SampleLoanFunding_lenderCaseId_idx" ON "SampleLoanFunding"("lenderCaseId");

-- CreateIndex
CREATE INDEX "SampleLoanFunding_confirmationDeadline_idx" ON "SampleLoanFunding"("confirmationDeadline");
