export const sampleApplicantIds = ['salary-worker', 'independent-worker', 'small-business'] as const;
export type SampleApplicantId = (typeof sampleApplicantIds)[number];

export const sampleDocumentIds = [
  'bank-statement',
  'payroll',
  'employment-contract',
  'sales-invoice',
  'paid-order',
  'utility-receipt',
] as const;
export type SampleDocumentId = (typeof sampleDocumentIds)[number];

export type SampleCaseStatus = 'DRAFT' | 'SUBMITTED' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
export type SampleDecision = 'REQUEST_INFO' | 'VERIFY' | 'REJECT';
export type SampleEventAction = 'CREATED' | 'DOCUMENT_ADDED' | 'SUBMITTED' | SampleDecision;

export interface SampleCatalog {
  applicants: { id: SampleApplicantId; name: string; segment: string }[];
  documents: { id: SampleDocumentId; title: string; source: string; period: string }[];
  reviewEnabled: boolean;
}

export interface SampleCaseSummary {
  id: string;
  name: string;
  segment: string;
  status: SampleCaseStatus;
  version: number;
  updatedAt: string;
}

export interface SampleCase extends SampleCaseSummary {
  supplementRequiredSince: number | null;
  documents: {
    id: string;
    templateId: SampleDocumentId;
    title: string;
    source: string;
    period: string;
    status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUPERSEDED';
    addedVersion: number;
  }[];
  history: {
    version: number;
    actor: 'BORROWER' | 'REVIEWER';
    action: SampleEventAction;
    note: string | null;
    createdAt: string;
  }[];
}
