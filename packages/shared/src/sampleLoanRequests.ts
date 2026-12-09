export type SampleLoanStatus = 'DRAFT' | 'OPEN_FOR_FUNDING' | 'RESERVED' | 'CANCELLED' | 'EXPIRED';

export const sampleLoanPurposes = ['LIVING_EXPENSES', 'WORK_EXPENSES', 'BUSINESS_EXPENSES'] as const;
export type SampleLoanPurpose = (typeof sampleLoanPurposes)[number];

export const SAMPLE_FUNDING_WINDOW_MS = 72 * 60 * 60 * 1000;
export const SAMPLE_RESERVATION_WINDOW_MS = 30 * 60 * 1000;

export interface SampleLoanRequest {
  id: string;
  version: number;
  borrower: string;
  status: SampleLoanStatus;
  purpose: SampleLoanPurpose;
  principal: number;
  termMonths: number;
  annualRateBps: number;
  fundingDeadline: string | null;
  reservationDeadline: string | null;
  isMine: boolean;
  belongsToMyIdentity: boolean;
  isReservedByMe: boolean;
}

export interface SampleLoanOverview {
  mine: SampleLoanRequest[];
  marketplace: SampleLoanRequest[];
  canPublish: boolean;
}
