CREATE TABLE "SampleReservationAttempt" (
  "requestId" TEXT NOT NULL REFERENCES "SampleLoanRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lenderKey" TEXT NOT NULL,
  "reservedAt" DATETIME NOT NULL,
  PRIMARY KEY ("requestId", "lenderKey")
);

INSERT INTO "SampleReservationAttempt" ("requestId", "lenderKey", "reservedAt")
SELECT r."id",
       CASE WHEN c."accountId" IS NOT NULL THEN 'account:' || c."accountId" ELSE 'sample:' || c."applicantId" END,
       r."reservedAt"
FROM "SampleLoanRequest" AS r
JOIN "SampleIntakeCase" AS c ON c."id" = r."reservedByCaseId"
WHERE r."reservedAt" IS NOT NULL;
