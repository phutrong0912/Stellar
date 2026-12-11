ALTER TABLE "SampleIntakeCase" ADD COLUMN "incomeEvidence" TEXT;

CREATE TABLE "SampleLoanLimit" (
  "borrowerCaseId" TEXT NOT NULL REFERENCES "SampleIntakeCase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "termMonths" INTEGER NOT NULL,
  "estimatedLimit" INTEGER,
  "score" INTEGER NOT NULL,
  "grade" TEXT NOT NULL,
  "calculatedAt" DATETIME NOT NULL,
  PRIMARY KEY ("borrowerCaseId", "termMonths")
);
