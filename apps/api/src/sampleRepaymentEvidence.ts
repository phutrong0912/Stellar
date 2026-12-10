import type { Prisma } from '@prisma/client';
import { installmentDate } from '@stellar-p2p/shared';

const vietnamOffsetMs = 7 * 60 * 60 * 1_000;
const dayMs = 24 * 60 * 60 * 1_000;

function vietnamDate(timestamp: Date): string {
  return new Date(timestamp.getTime() + vietnamOffsetMs).toISOString().slice(0, 10);
}

export function settlementDueDate(disbursedAt: Date, installment: number): string {
  return installmentDate(new Date(disbursedAt.getTime() + vietnamOffsetMs), installment);
}

export function repaymentPeriods(
  disbursedAt: Date,
  installments: { number: number; paidAt: Date | null }[],
  now: Date,
) {
  const today = Date.parse(vietnamDate(now));
  return installments.map((row) => {
    const dueDate = settlementDueDate(disbursedAt, row.number);
    const paidAt = row.paidAt && row.paidAt <= now ? row.paidAt : null;
    return {
      dueDate,
      paidAt,
      onTime: paidAt !== null && vietnamDate(paidAt) <= dueDate,
      overdueDays: paidAt ? 0 : Math.max(0, (today - Date.parse(dueDate)) / dayMs),
    };
  });
}

export const defaultReviewDays = 91;

export interface RepaymentEvidence {
  onTime: number;
  due: number;
  overdueDays: number;
}

export async function repaymentEvidence(db: Prisma.TransactionClient, caseIds: string[], now: Date) {
  const byCase = new Map<string, RepaymentEvidence>();
  if (!caseIds.length) return byCase;
  const loans = await db.sampleLoanRequest.findMany({
    where: { borrowerCaseId: { in: caseIds }, settlementMode: 'TESTNET', status: { in: ['DISBURSED', 'SETTLED'] } },
    select: {
      borrowerCaseId: true,
      status: true,
      termMonths: true,
      escrow: { select: {
        disbursedAt: true, settledAt: true,
        installments: { select: { number: true, paidAt: true }, orderBy: { number: 'asc' } },
      } },
    },
  });
  for (const { borrowerCaseId, status, termMonths, escrow } of loans) {
    if (!escrow?.disbursedAt || escrow.installments.length !== termMonths) continue;
    const { disbursedAt, settledAt, installments } = escrow;
    if (!installments.every((row, index) => row.number === index + 1 &&
      (!row.paidAt || (row.paidAt >= disbursedAt && (!settledAt || row.paidAt <= settledAt))))) continue;
    if (status === 'SETTLED' && (!settledAt || installments.some((row) => !row.paidAt))) continue;
    const evidence = byCase.get(borrowerCaseId) ?? { onTime: 0, due: 0, overdueDays: 0 };
    for (const row of repaymentPeriods(disbursedAt, installments, now)) {
      if (row.onTime) evidence.onTime++;
      if (row.paidAt || row.overdueDays > 0) evidence.due++;
      evidence.overdueDays = Math.max(evidence.overdueDays, row.overdueDays);
    }
    byCase.set(borrowerCaseId, evidence);
  }
  return byCase;
}

export async function getRepaymentEvidence(db: Prisma.TransactionClient, caseId: string, now: Date) {
  return (await repaymentEvidence(db, [caseId], now)).get(caseId);
}
