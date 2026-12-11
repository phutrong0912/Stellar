import type { TestLoanGrade } from './testLoanQuote.js';

export const sampleApplicantIds = ['salary-worker', 'independent-worker', 'small-business', 'new-enterprise'] as const;
export type SampleApplicantId = (typeof sampleApplicantIds)[number];

export const sampleDocumentIds = [
  'bank-statement',
  'payroll',
  'employment-contract',
  'sales-invoice',
  'paid-order',
  'utility-receipt',
  'business-registration',
  'business-bank-statement',
  'operating-expenses',
  'supplier-payments',
] as const;
export type SampleDocumentId = (typeof sampleDocumentIds)[number];

export type SampleCaseStatus = 'DRAFT' | 'SUBMITTED' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
export type SampleDecision = 'REQUEST_INFO' | 'VERIFY' | 'REJECT';
export type SampleEventAction = 'CREATED' | 'DOCUMENT_ADDED' | 'SUBMITTED' | SampleDecision;

export interface SampleCatalog {
  applicants: { id: SampleApplicantId; name: string; segment: string; description: string; documents: readonly SampleDocumentId[] }[];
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
  submittedBy?: string;
}

export interface SampleCase extends SampleCaseSummary {
  applicantId: SampleApplicantId;
  requiredDocuments: SampleDocumentId[];
  assessment: SampleAssessment | null;
  supplementRequiredSince: number | null;
  documents: {
    id: string;
    templateId: SampleDocumentId | 'other';
    attachment?: { fileName: string; contentType: string };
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

export interface SampleAssessment {
  score: number;
  grade: TestLoanGrade;
  components: { label: string; points: number; maximum: number }[];
  operatingMonths: number;
  note: string;
  months: (SampleIncomeMonth & { ratioBps: number | null })[];
  incomeVerificationBps: number;
  existingMonthlyDebt: number;
  repaymentHistory?: { onTime: number; due: number; overdueDays: number };
}

export interface SampleIncomeMonth {
  month: string;
  declared: number;
  received: number;
  costs: number;
}

export interface TestnetReputationStatus {
  contractId: string;
  state: 'PENDING' | 'CONFIRMED';
  version: number | null;
  expiresAt: string;
}
