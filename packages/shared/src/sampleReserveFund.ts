export interface SampleReserveOverview {
  balance: number;
  nextMonth: string | null;
  claims: {
    requestId: string;
    borrower: string;
    status: 'PENDING_REVIEW' | 'APPROVED' | 'PAID_SIMULATED';
    outstandingPrincipal: number;
    maximumSupport: number;
    approvedMonth: string | null;
    approvedBy: string | null;
    approvedAt: string | null;
    paidAmount: number | null;
  }[];
  batches: {
    month: string;
    paidAt: string;
    paidBy: string;
    balanceBefore: number;
    balanceAfter: number;
    claims: { requestId: string; borrower: string; principalAtPayout: number; paidAmount: number }[];
  }[];
}
