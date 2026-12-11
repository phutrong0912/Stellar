ALTER TABLE "Account" ADD COLUMN "walletAddress" TEXT;
CREATE UNIQUE INDEX "Account_walletAddress_key" ON "Account"("walletAddress");
ALTER TABLE "SampleIntakeCase" ADD COLUMN "assessmentPolicy" TEXT;

CREATE TABLE "WalletChallenge" (
  "accountId" TEXT NOT NULL PRIMARY KEY,
  "nonce" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  CONSTRAINT "WalletChallenge_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
