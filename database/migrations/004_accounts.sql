CREATE TABLE "Account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "username" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" TEXT NOT NULL CHECK ("role" IN ('BORROWER','LENDER','REVIEWER')),
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Account_username_key" ON "Account"("username");

CREATE TABLE "AccountSession" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  CONSTRAINT "AccountSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AccountSession_expiresAt_idx" ON "AccountSession"("expiresAt");

ALTER TABLE "SampleIntakeCase" ADD COLUMN "accountId" TEXT REFERENCES "Account" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "SampleIntakeCase_accountId_key" ON "SampleIntakeCase"("accountId");
