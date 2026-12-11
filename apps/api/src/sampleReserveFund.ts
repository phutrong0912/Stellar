import type { Prisma, PrismaClient } from '@prisma/client';
import type { SampleReserveOverview } from '@stellar-p2p/shared';
import type { DefaultReviewLedger } from './sampleDefaultReviews.js';
import { fail } from './sampleRouteSupport.js';

const initialBalance = 10_000_000;
const fundId = 1;
const vietnamMonth = (now: Date) => new Date(now.getTime() + 7 * 60 * 60 * 1_000).toISOString().slice(0, 7);
const maximumSupport = (principal: number) => Math.floor(principal * 3 / 10);

const details = {
  borrower: { select: { name: true } },
  defaultDecision: { select: { confirmedAt: true } },
  escrow: { include: { installments: true } },
  reserveClaim: { include: { approver: { select: { username: true } } } },
} as const;
type ReserveLoan = Prisma.SampleLoanRequestGetPayload<{ include: typeof details }>;

const confirmedLoans = {
  settlementMode: 'TESTNET',
  defaultDecision: { confirmedAt: { not: null } },
} satisfies Prisma.SampleLoanRequestWhereInput;

function currentPrincipal(loan: ReserveLoan, now: Date) {
  if (loan.status === 'SETTLED') return 0;
  if (loan.status !== 'DISBURSED' || !loan.escrow?.disbursedAt || loan.escrow.installments.length !== loan.termMonths) return null;
  return loan.escrow.installments.reduce((sum, row) => sum + (row.paidAt && row.paidAt <= now ? 0 : row.principal), 0);
}

async function reconcileOutstanding(loan: ReserveLoan, ledger?: DefaultReviewLedger) {
  if (loan.status === 'SETTLED') return;
  if (!ledger || loan.escrow?.contractId !== ledger.deployment.contractId) {
    return fail(503, 'Cần cấu hình đối soát Stellar cho khoản vay trước khi xử lý quỹ.');
  }
  try {
    await ledger.reconcile(loan.id);
  } catch {
    return fail(503, 'Chưa đối soát được dư gốc trên Stellar. Hãy thử lại.');
  }
}

function checkedPrincipal(loan: ReserveLoan, now: Date) {
  const principal = currentPrincipal(loan, now);
  if (principal === null) return fail(409, 'Khoản vay chưa có đủ lịch trả nợ để xác định dư gốc.');
  if (loan.escrow?.pendingAction === 'REPAY' && loan.escrow.pendingUntil && loan.escrow.pendingUntil > now) {
    return fail(409, 'Có giao dịch trả nợ đang chờ. Hãy xử lý quỹ sau khi đối soát xong.');
  }
  return principal;
}

export function allocateReserve(claims: { requestId: string; principal: number }[], balance: number) {
  const allocations = claims.map(({ requestId, principal }) => ({
    requestId, weight: BigInt(principal) * 3n, cap: maximumSupport(principal), amount: 0, remainder: 0n,
  }));
  const capTotal = allocations.reduce((sum, item) => sum + item.cap, 0);
  if (capTotal <= balance) return new Map(allocations.map((item) => [item.requestId, item.cap]));
  const weightTotal = allocations.reduce((sum, item) => sum + item.weight, 0n);
  let remaining = balance;
  for (const item of allocations) {
    const numerator = BigInt(balance) * item.weight;
    item.amount = Math.min(item.cap, Number(numerator / weightTotal));
    item.remainder = numerator % weightTotal;
    remaining -= item.amount;
  }
  allocations.sort((a, b) => a.remainder === b.remainder
    ? (a.requestId < b.requestId ? -1 : a.requestId > b.requestId ? 1 : 0)
    : a.remainder > b.remainder ? -1 : 1);
  while (remaining > 0) {
    for (const item of allocations) {
      if (item.amount >= item.cap) continue;
      item.amount++;
      remaining--;
      if (!remaining) break;
    }
  }
  return new Map(allocations.map((item) => [item.requestId, item.amount]));
}

function nextMonth(db: Prisma.TransactionClient, now: Date) {
  return db.sampleReserveClaim.findFirst({
    where: { batchMonth: null, month: { lt: vietnamMonth(now) } },
    orderBy: { month: 'asc' }, select: { month: true },
  });
}

export async function reserveOverview(db: PrismaClient, now: Date): Promise<SampleReserveOverview> {
  return db.$transaction(async (tx) => {
    const [fund, next, loans, batches] = await Promise.all([
      tx.sampleReserveFund.findUnique({ where: { id: fundId } }),
      nextMonth(tx, now),
      tx.sampleLoanRequest.findMany({ where: confirmedLoans, include: details, orderBy: { id: 'asc' } }),
      tx.sampleReserveBatch.findMany({ orderBy: { month: 'desc' }, include: {
        executor: { select: { username: true } },
        claims: { orderBy: { requestId: 'asc' }, include: { loan: { select: { borrower: { select: { name: true } } } } } },
      } }),
    ]);
    return {
      balance: fund?.balance ?? initialBalance, nextMonth: next?.month ?? null,
      claims: loans.flatMap((loan) => {
        const principal = currentPrincipal(loan, now);
        const claim = loan.reserveClaim;
        if (!claim && (principal === null || maximumSupport(principal) === 0)) return [];
        const supportPrincipal = Math.min(principal ?? 0, claim?.approvedPrincipal ?? Infinity);
        return [{
          requestId: loan.id, borrower: loan.borrower.name,
          status: claim?.batchMonth ? 'PAID_SIMULATED' as const : claim ? 'APPROVED' as const : 'PENDING_REVIEW' as const,
          outstandingPrincipal: principal ?? 0, maximumSupport: maximumSupport(supportPrincipal),
          approvedMonth: claim?.month ?? null, approvedBy: claim?.approver.username ?? null,
          approvedAt: claim?.approvedAt.toISOString() ?? null, paidAmount: claim?.paidAmount ?? null,
        }];
      }),
      batches: batches.map((batch) => ({
        month: batch.month, paidAt: batch.paidAt.toISOString(), paidBy: batch.executor.username,
        balanceBefore: batch.balanceBefore, balanceAfter: batch.balanceAfter,
        claims: batch.claims.map((claim) => ({
          requestId: claim.requestId, borrower: claim.loan.borrower.name,
          principalAtPayout: claim.principalAtPayout!, paidAmount: claim.paidAmount!,
        })),
      })),
    };
  });
}

function handleWriteConflict(error: unknown): never {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2002' || code === 'P2034' || code === 'P2028') {
    return fail(409, 'Dữ liệu quỹ vừa thay đổi hoặc đã được xử lý. Hãy tải lại.');
  }
  throw error;
}

export async function approveReserveClaim(db: PrismaClient, clock: () => Date, ledger: DefaultReviewLedger | undefined, requestId: string, accountId: string) {
  const loan = await db.sampleLoanRequest.findFirst({ where: { id: requestId, ...confirmedLoans }, include: details });
  if (!loan) return fail(404, 'Chỉ khoản đã xác nhận vỡ nợ đủ điều kiện xem xét chi quỹ.');
  if (loan.reserveClaim) return fail(409, 'Khoản này đã được duyệt chi quỹ.');
  await reconcileOutstanding(loan, ledger);
  await db.$transaction(async (tx) => {
    const current = await tx.sampleLoanRequest.findFirst({ where: { id: requestId, ...confirmedLoans }, include: details });
    if (!current || current.reserveClaim) return fail(409, 'Khoản vay vừa thay đổi. Hãy tải lại.');
    const now = clock();
    const principal = checkedPrincipal(current, now);
    if (maximumSupport(principal) === 0) return fail(409, 'Khoản vay không còn dư gốc đủ để hỗ trợ.');
    await tx.sampleReserveClaim.create({ data: {
      requestId, approvedById: accountId, approvedAt: now, approvedPrincipal: principal, month: vietnamMonth(now),
    } });
  }).catch(handleWriteConflict);
}

export async function payReserveBatch(db: PrismaClient, clock: () => Date, ledger: DefaultReviewLedger | undefined, month: string, accountId: string) {
  if ((await nextMonth(db, clock()))?.month !== month) return fail(409, 'Đợt này chưa chốt hoặc đã được xử lý. Hãy tải lại.');
  const where = { ...confirmedLoans, reserveClaim: { month, batchMonth: null } };
  const loans = await db.sampleLoanRequest.findMany({ where, include: details });
  for (const loan of loans) await reconcileOutstanding(loan, ledger);
  await db.$transaction(async (tx) => {
    const fund = await tx.sampleReserveFund.upsert({
      where: { id: fundId }, update: {}, create: { id: fundId, balance: initialBalance },
    });
    const now = clock();
    if ((await nextMonth(tx, now))?.month !== month) return fail(409, 'Đợt chi đã thay đổi. Hãy tải lại.');
    const current = await tx.sampleLoanRequest.findMany({ where, include: details });
    const checkedIds = new Set(loans.map((loan) => loan.id));
    if (current.length !== loans.length || current.some((loan) => !checkedIds.has(loan.id))) {
      return fail(409, 'Danh sách đợt chi vừa thay đổi. Hãy tải lại.');
    }
    const claims = current.map((loan) => ({
      requestId: loan.id, principal: Math.min(checkedPrincipal(loan, now), loan.reserveClaim!.approvedPrincipal),
    }));
    const allocations = allocateReserve(claims, fund.balance);
    const total = [...allocations.values()].reduce((sum, value) => sum + value, 0);
    const updatedFund = await tx.sampleReserveFund.updateMany({
      where: { id: fundId, balance: fund.balance }, data: { balance: { decrement: total } },
    });
    if (!updatedFund.count) return fail(409, 'Số dư quỹ vừa thay đổi. Hãy tải lại.');
    await tx.sampleReserveBatch.create({ data: {
      month, paidAt: now, paidById: accountId, balanceBefore: fund.balance, balanceAfter: fund.balance - total,
    } });
    for (const claim of claims) {
      const updated = await tx.sampleReserveClaim.updateMany({
        where: { requestId: claim.requestId, batchMonth: null },
        data: { batchMonth: month, paidAmount: allocations.get(claim.requestId)!, principalAtPayout: claim.principal },
      });
      if (!updated.count) return fail(409, 'Khoản vay đã được xử lý trong một đợt chi.');
    }
  }).catch(handleWriteConflict);
}
