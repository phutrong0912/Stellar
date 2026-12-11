CREATE TABLE "SampleDocumentAttachment" (
    "documentId" TEXT NOT NULL PRIMARY KEY,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "encrypted" BLOB NOT NULL,
    CONSTRAINT "SampleDocumentAttachment_documentId_fkey"
        FOREIGN KEY ("documentId") REFERENCES "SampleIntakeDocument" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
