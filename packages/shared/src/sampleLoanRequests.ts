import type { TestLoanGrade } from './testLoanQuote.js';

export type SampleLoanStatus = 'DRAFT' | 'OPEN_FOR_FUNDING' | 'RESERVED' | 'FUNDED' | 'DISBURSED' | 'SETTLED' | 'REFUND_PENDING' | 'REFUNDED' | 'CANCELLED' | 'EXPIRED';

export const testnetEscrowActions = ['FUND', 'DISBURSE', 'CANCEL', 'REFUND', 'REPAY'] as const;
export type TestnetEscrowAction = typeof testnetEscrowActions[number];

export interface TestnetEscrowDeployment {
  contractId: string;
  assetCode: 'TVND';
  assetIssuer: string;
  assetContractId: string;
}

export const sampleLoanPurposes = ['LIVING_EXPENSES', 'WORK_EXPENSES', 'BUSINESS_EXPENSES'] as const;
export type SampleLoanPurpose = (typeof sampleLoanPurposes)[number];

export const SAMPLE_FUNDING_WINDOW_MS = 72 * 60 * 60 * 1000;
export const SAMPLE_RESERVATION_WINDOW_MS = 30 * 60 * 1000;
export const SAMPLE_CONFIRMATION_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SAMPLE_WALLET_OPENING_BALANCE = 10_000_000;

export interface SampleLoanRequest {
  id: string;
  version: number;
  borrower: string;
  status: SampleLoanStatus;
  purpose: SampleLoanPurpose;
  principal: number;
  termMonths: number;
  annualRateBps: number;
  settlementMode: 'MOCK' | 'TESTNET';
  escrow: {
    contractId: string;
    fundedAt: string | null;
    acceptUntil: string | null;
    disbursedAt: string | null;
    refundedAt: string | null;
    settledAt: string | null;
    installments: {
      number: number;
      principal: number;
      interest: number;
      dueDate: string | null;
      paidAt: string | null;
      transactionHash: string | null;
    }[];
    fundHash: string | null;
    disburseHash: string | null;
    refundHash: string | null;
    needsReconciliation: boolean;
  } | null;
  assessment: { score: number; grade: TestLoanGrade } | null;
  fundingDeadline: string | null;
  reservationDeadline: string | null;
  funding: {
    principal: number;
    fundedAt: string;
    confirmationDeadline: string;
    refundedAt: string | null;
  } | null;
  isMine: boolean;
  belongsToMyIdentity: boolean;
  isReservedByMe: boolean;
}

export interface SampleLoanOverview {
  mine: SampleLoanRequest[];
  marketplace: SampleLoanRequest[];
  lending: SampleLoanRequest[];
  availableSampleFunds: number;
  canPublish: boolean;
  testnet: TestnetEscrowDeployment | null;
}

export interface SampleLoanPreview {
  estimatedLimit: number | null;
  remainingCash: number;
  maxMonthlyPayment: number;
  annualRateBps: number | null;
  totalInterest: number | null;
  totalRepayable: number | null;
  installments: { date: string; principal: number; interest: number; total: number }[];
  reason: string | null;
}
