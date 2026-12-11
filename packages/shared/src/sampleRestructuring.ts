export type RestructureRole = 'BORROWER' | 'LENDER' | 'RISK_MANAGER';
export type RestructureKind = 'DEFER' | 'EXTEND' | 'REDISTRIBUTE';

export interface RestructureInstallment {
  dueDate: string;
  principal: number;
  interest: number;
}

export interface RestructureHistoryEntry extends RestructureInstallment {
  number: number;
  paidAt: string | null;
  overdueDays: number;
  transactionHash: string | null;
}

export interface SampleRestructureProposal {
  id: string;
  kind: RestructureKind;
  note: string;
  proposedAt: string;
  previousSchedule: RestructureInstallment[];
  proposedSchedule: RestructureInstallment[];
  historyAtProposal: RestructureHistoryEntry[];
  historyAtApplication: RestructureHistoryEntry[] | null;
  borrowerConfirmedAt: string | null;
  lenderConfirmedAt: string | null;
  managerConfirmedAt: string | null;
  appliedAt: string | null;
  status: 'PENDING' | 'APPLIED_SIMULATED' | 'STALE';
}

export interface SampleRestructureLoan {
  id: string;
  borrower: string;
  annualRateBps: number;
  calendarDate: string;
  originalHistory: RestructureHistoryEntry[];
  currentSchedule: RestructureInstallment[];
  overdueDays: number;
  canPropose: boolean;
  proposals: SampleRestructureProposal[];
}
