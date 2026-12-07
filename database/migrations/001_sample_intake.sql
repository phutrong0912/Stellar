-- CreateTable
CREATE TABLE "SampleIntakeCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerTokenHash" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "supplementRequiredSince" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SampleIntakeDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "addedVersion" INTEGER NOT NULL,
    CONSTRAINT "SampleIntakeDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SampleIntakeCase" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SampleIntakeEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SampleIntakeEvent_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SampleIntakeCase" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "SampleIntakeCase_ownerTokenHash_key" ON "SampleIntakeCase"("ownerTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "SampleIntakeDocument_caseId_addedVersion_key" ON "SampleIntakeDocument"("caseId", "addedVersion");

-- CreateIndex
CREATE UNIQUE INDEX "SampleIntakeEvent_caseId_version_key" ON "SampleIntakeEvent"("caseId", "version");
