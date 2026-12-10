import type { Prisma, PrismaClient } from '@prisma/client';
import type { SampleDefaultReview } from '@stellar-p2p/shared';
import { defaultReviewDays, repaymentPeriods } from './sampleRepaymentEvidence.js';
import type { TestnetLoanEscrow } from './testnetLoanEscrow.js';
import { fail } from './sampleRouteSupport.js';

const reviewDetails = {
  borrower: { select: { name: true } },
  escrow: { include: { installments: { orderBy: { number: 'asc' } } } },
  defaultDecision: { include: {
    reviewer: { select: { username: true } },
    approver: { select: { username: true } },
  } },
} as const;

type ReviewLoan = Prisma.SampleLoanRequestGetPayload<{ include: typeof reviewDetails }>;
export type DefaultReviewLedger = Pick<TestnetLoanEscrow, 'deployment' | 'reconcile'>;
const openTestnet = { status: 'DISBURSED', settlementMode: 'TESTNET', escrow: { disbursedAt: { not: null } } };

function summarize(loan: ReviewLoan, now: Date, reconciliation: SampleDefaultReview['reconciliation']): SampleDefaultReview | null {
  const escrow = loan.escrow;
  const decision = loan.defaultDecision;
  if (!escrow?.disbursedAt || escrow.installments.length !== loan.termMonths) return null;
  const timing = repaymentPeriods(escrow.disbursedAt, escrow.installments, now);
  const installments = escrow.installments.map(({ number, principal, interest, transactionHash }, index) => {
    const { dueDate, paidAt, overdueDays } = timing[index]!;
    return { number, principal, interest, dueDate, paidAt: paidAt?.toISOString() ?? null, overdueDays, transactionHash };
  });
  const overdueDays = Math.max(0, ...installments.map((item) => item.overdueDays));
  if (!decision?.confirmedAt && overdueDays < defaultReviewDays) return null;
  const unpaid = installments.filter((item) => !item.paidAt);
  return {
    requestId: loan.id, version: loan.version, borrower: loan.borrower.name,
    status: decision?.confirmedAt ? 'DEFAULTED' : 'DEFAULT_REVIEW', overdueDays, reconciliation,
    repaymentPending: escrow.pendingAction === 'REPAY' && !!escrow.pendingUntil && escrow.pendingUntil > now,
    review: decision ? {
      by: decision.reviewer.username, at: decision.reviewedAt.toISOString(), note: decision.reviewNote,
      current: decision.reviewVersion === loan.version,
    } : null,
    confirmation: decision?.confirmedAt && decision.approver ? {
      by: decision.approver.username, at: decision.confirmedAt.toISOString(), note: decision.confirmationNote!,
      principal: decision.confirmedPrincipal!, overdueDays: decision.confirmedOverdueDays!,
    } : null,
    outstandingPrincipal: unpaid.reduce((sum, item) => sum + item.principal, 0),
    outstandingInterest: unpaid.reduce((sum, item) => sum + item.interest, 0),
    installments,
  };
}

export async function listDefaultReviews(db: PrismaClient, clock: () => Date, escrow?: DefaultReviewLedger) {
  const reviewable = { OR: [openTestnet, { defaultDecision: { confirmedAt: { not: null } } }] };
  const candidates = await db.sampleLoanRequest.findMany({ where: reviewable, include: reviewDetails });
  const now = clock();
  const dueForReview = candidates.filter((loan) => summarize(loan, now, 'UNAVAILABLE'));
  const checked = new Set<string>();
  if (escrow) {
    await Promise.allSettled(dueForReview.map(async (loan) => {
      if (loan.escrow?.contractId !== escrow.deployment.contractId) return;
      await escrow.reconcile(loan.id);
      checked.add(loan.id);
    }));
  }
  // Re-read after checking ledger so a caught-up loan leaves the queue on the same refresh.
  if (!dueForReview.length) return [];
  const current = await db.sampleLoanRequest.findMany({
    where: { ...reviewable, id: { in: dueForReview.map((loan) => loan.id) } },
    include: reviewDetails,
  });
  const asOf = clock();
  return current.flatMap((loan) => {
    const result = summarize(loan, asOf, checked.has(loan.id) ? 'CHECKED' : 'UNAVAILABLE');
    return result ? [result] : [];
  }).sort((first, second) => first.status === second.status
    ? second.overdueDays - first.overdueDays || first.requestId.localeCompare(second.requestId)
    : first.status === 'DEFAULT_REVIEW' ? -1 : 1);
}

type DecisionInput = { expectedVersion: number; note: string } &
  ({ action: 'REVIEW' } | { action: 'CONFIRM'; reviewedAt: string });

export async function decideDefault(
  db: PrismaClient, clock: () => Date, escrow: DefaultReviewLedger | undefined,
  requestId: string, accountId: string, input: DecisionInput,
) {
  const existing = await db.sampleLoanRequest.findUnique({ where: { id: requestId }, include: reviewDetails });
  if (!existing || existing.settlementMode !== 'TESTNET') return fail(404, 'Không tìm thấy khoản vay Testnet.');
  if (existing.status !== 'DISBURSED' || existing.defaultDecision?.confirmedAt) {
    return fail(409, 'Khoản vay đã được xử lý. Hãy tải lại hàng chờ.');
  }
  if (!escrow || existing.escrow?.contractId !== escrow.deployment.contractId) {
    return fail(503, 'Cần đối soát khoản vay với Stellar trước khi lưu quyết định.');
  }
  try {
    await escrow.reconcile(requestId);
  } catch {
    return fail(503, 'Chưa đối soát được khoản vay với Stellar. Hãy tải lại và thử lại.');
  }
  return db.$transaction(async (tx) => {
    const loan = await tx.sampleLoanRequest.findUnique({ where: { id: requestId }, include: reviewDetails });
    const now = clock();
    if (!loan || loan.status !== 'DISBURSED' || loan.version !== input.expectedVersion || loan.defaultDecision?.confirmedAt) {
      return fail(409, 'Khoản vay vừa thay đổi. Hãy tải lại hàng chờ.');
    }
    const review = summarize(loan, now, 'CHECKED');
    if (!review || review.outstandingPrincipal <= 0) return fail(409, 'Khoản vay không còn đủ điều kiện xem xét vỡ nợ.');
    if (review.repaymentPending) return fail(409, 'Có giao dịch trả nợ đang chờ đối soát. Hãy tải lại sau khi giao dịch được xử lý.');

    if (input.action === 'REVIEW') {
      const result = { reviewedById: accountId, reviewedAt: now, reviewVersion: loan.version, reviewNote: input.note };
      await tx.sampleDefaultDecision.upsert({ where: { requestId }, create: { requestId, ...result }, update: result });
    } else {
      const prior = loan.defaultDecision;
      if (!prior || prior.reviewVersion !== loan.version || prior.reviewedAt.toISOString() !== input.reviewedAt) {
        return fail(409, 'Cần kết quả thẩm định mới cho tình trạng hiện tại của khoản vay.');
      }
      if (prior.reviewedById === accountId) return fail(403, 'Người xác nhận phải khác người đã thẩm định.');
      const updated = await tx.sampleDefaultDecision.updateMany({
        where: { requestId, confirmedAt: null },
        data: {
          confirmedById: accountId, confirmedAt: now, confirmationNote: input.note,
          confirmedPrincipal: review.outstandingPrincipal, confirmedOverdueDays: review.overdueDays,
        },
      });
      if (!updated.count) return fail(409, 'Khoản vay đã được xác nhận. Hãy tải lại hàng chờ.');
    }
    const updated = await tx.sampleLoanRequest.findUniqueOrThrow({ where: { id: requestId }, include: reviewDetails });
    return summarize(updated, now, 'CHECKED')!;
  });
}
