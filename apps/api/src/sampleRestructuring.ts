import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  parseCalendarDate, type RestructureHistoryEntry, type RestructureInstallment, type RestructureKind,
  type RestructureRole, type SampleRestructureLoan, type SampleRestructureProposal,
} from '@stellar-p2p/shared';
import { z } from 'zod';
import { repaymentPeriods } from './sampleRepaymentEvidence.js';
import { fail } from './sampleRouteSupport.js';

const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const restructureInput = z.object({
  clientRequestId: z.string().uuid(),
  kind: z.enum(['DEFER', 'EXTEND', 'REDISTRIBUTE']),
  note: z.string().trim().min(1).max(500),
  installments: z.array(z.object({
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), principal: amount, interest: amount,
  }).strict()).min(1),
}).strict();

type StaffOrParty = { id: string; role: RestructureRole };
type ProposalInput = z.infer<typeof restructureInput>;
const detail = {
  borrower: { select: { name: true, accountId: true } },
  escrow: { include: {
    lender: { select: { accountId: true } },
    installments: { orderBy: { number: 'asc' } },
  } },
  restructureProposals: { orderBy: [{ proposedAt: 'desc' }, { id: 'asc' }] },
} satisfies Prisma.SampleLoanRequestInclude;

type Loan = Prisma.SampleLoanRequestGetPayload<{ include: typeof detail }>;
type Proposal = Loan['restructureProposals'][number];
const calendar = (now: Date) => new Date(now.getTime() + 7 * 60 * 60 * 1_000).toISOString().slice(0, 10);
const scheduleFrom = (json: string) => JSON.parse(json) as RestructureInstallment[];
const historyFrom = (json: string) => JSON.parse(json) as RestructureHistoryEntry[];
const iso = (value: Date | null) => value?.toISOString() ?? null;

function visibleTo(actor: StaffOrParty): Prisma.SampleLoanRequestWhereInput {
  switch (actor.role) {
    case 'BORROWER': return { borrower: { accountId: actor.id } };
    case 'LENDER': return { escrow: { lender: { accountId: actor.id } } };
    case 'RISK_MANAGER': return { restructureProposals: { some: {} } };
  }
}

function ledgerState(loan: Loan, now: Date) {
  const escrow = loan.escrow;
  if (!escrow?.disbursedAt || escrow.installments.length !== loan.termMonths) return null;
  const dates = repaymentPeriods(escrow.disbursedAt, escrow.installments, now);
  const history = escrow.installments.map(({ number, principal, interest, transactionHash }, index): RestructureHistoryEntry => {
    const { dueDate, paidAt, overdueDays } = dates[index]!;
    const daysLate = paidAt ? Math.max(0, (Date.parse(calendar(paidAt)) - Date.parse(dueDate)) / 86_400_000) : overdueDays;
    return { number, dueDate, principal, interest, paidAt: iso(paidAt), overdueDays: daysLate, transactionHash };
  });
  const fingerprint = createHash('sha256').update(JSON.stringify(history.map(({ number, dueDate, principal, interest, paidAt }) =>
    [number, dueDate, principal, interest, paidAt],
  ))).digest('hex');
  const lastApplied = loan.restructureProposals.reduce<Proposal | null>((latest, proposal) =>
    (proposal.appliedRevision ?? 0) > (latest?.appliedRevision ?? 0) ? proposal : latest, null);
  const originalRemaining = history.filter((row) => !row.paidAt).map(({ dueDate, principal, interest }) => ({ dueDate, principal, interest }));
  const currentSchedule = lastApplied?.ledgerFingerprint === fingerprint ? scheduleFrom(lastApplied.scheduleProposed) : originalRemaining;
  return { fingerprint, history, currentSchedule, lastApplied };
}

function stale(proposal: Proposal, loan: Loan, fingerprint: string, today: string) {
  return !!proposal.supersededAt || loan.status !== 'DISBURSED' || proposal.ledgerFingerprint !== fingerprint ||
    scheduleFrom(proposal.scheduleProposed)[0]!.dueDate < today;
}

function serializeProposal(proposal: Proposal, loan: Loan, fingerprint: string, today: string): SampleRestructureProposal {
  return {
    id: proposal.id, kind: proposal.kind as RestructureKind, note: proposal.note, proposedAt: proposal.proposedAt.toISOString(),
    previousSchedule: scheduleFrom(proposal.scheduleBefore), proposedSchedule: scheduleFrom(proposal.scheduleProposed),
    historyAtProposal: historyFrom(proposal.historyAtProposal),
    historyAtApplication: proposal.historyAtApplication ? historyFrom(proposal.historyAtApplication) : null,
    borrowerConfirmedAt: iso(proposal.borrowerConfirmedAt), lenderConfirmedAt: iso(proposal.lenderConfirmedAt),
    managerConfirmedAt: iso(proposal.managerConfirmedAt), appliedAt: iso(proposal.appliedAt),
    status: proposal.appliedAt ? 'APPLIED_SIMULATED' : stale(proposal, loan, fingerprint, today) ? 'STALE' : 'PENDING',
  };
}

export async function listRestructures(db: PrismaClient, actor: StaffOrParty, now: Date): Promise<SampleRestructureLoan[]> {
  const loans = await db.sampleLoanRequest.findMany({
    where: { ...visibleTo(actor), settlementMode: 'TESTNET', status: { in: ['DISBURSED', 'SETTLED'] } },
    include: detail, orderBy: { createdAt: 'desc' },
  });
  const today = calendar(now);
  return loans.flatMap((loan) => {
    const state = ledgerState(loan, now);
    if (!state || (!loan.restructureProposals.length && loan.status !== 'DISBURSED')) return [];
    const proposals = loan.restructureProposals.map((proposal) => serializeProposal(proposal, loan, state.fingerprint, today));
    return [{
      id: loan.id, borrower: loan.borrower.name, annualRateBps: loan.annualRateBps,
      calendarDate: today, originalHistory: state.history, currentSchedule: state.currentSchedule,
      overdueDays: Math.max(0, ...state.currentSchedule.map((row) => (Date.parse(today) - Date.parse(row.dueDate)) / 86_400_000)),
      canPropose: actor.role === 'BORROWER' && loan.status === 'DISBURSED' && !!loan.escrow?.lender.accountId &&
        state.currentSchedule.length > 0 && !proposals.some((proposal) => proposal.status === 'PENDING'),
      proposals,
    }];
  });
}

function validateSchedule(input: ProposalInput, current: RestructureInstallment[], today: string) {
  const next = input.installments;
  let previous = '';
  for (const row of next) {
    try { parseCalendarDate(row.dueDate); } catch { return fail(400, 'Ngày đến hạn không hợp lệ.'); }
    if (row.dueDate < today || row.dueDate <= previous || row.principal + row.interest <= 0) {
      return fail(400, 'Mỗi kỳ cần có số tiền và ngày đến hạn theo thứ tự, từ hôm nay trở đi.');
    }
    previous = row.dueDate;
  }
  const total = (rows: RestructureInstallment[], key: 'principal' | 'interest') =>
    rows.reduce((sum, row) => sum + BigInt(row[key]), 0n);
  if (total(next, 'principal') !== total(current, 'principal') || total(next, 'interest') !== total(current, 'interest')) {
    return fail(400, 'Tổng gốc và tổng lãi của lịch đề xuất phải khớp nghĩa vụ còn lại.');
  }
  if (input.kind === 'DEFER' && (next.length !== current.length || next.some((row, i) => {
    const original = current[i]!;
    return row.dueDate < original.dueDate || row.principal !== original.principal || row.interest !== original.interest;
  }) || !next.some((row, i) => row.dueDate > current[i]!.dueDate))) {
    return fail(400, 'Dời ngày trả phải lùi ít nhất một kỳ và giữ nguyên số tiền từng kỳ.');
  }
  if (input.kind === 'EXTEND' && (next.length <= current.length || next.at(-1)!.dueDate <= current.at(-1)!.dueDate)) {
    return fail(400, 'Kéo dài kỳ hạn phải thêm kỳ trả và dời ngày đáo hạn.');
  }
  if (input.kind === 'REDISTRIBUTE' && (next.length !== current.length ||
      !next.some((row, i) => row.principal !== current[i]!.principal || row.interest !== current[i]!.interest))) {
    return fail(400, 'Điều chỉnh số tiền phải giữ số kỳ và thay đổi số tiền của ít nhất một kỳ.');
  }
}

function concurrentChange(error: unknown): never {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2002' || code === 'P2034' || code === 'P2028') return fail(409, 'Đề xuất vừa thay đổi. Hãy tải lại.');
  throw error;
}

export async function proposeRestructure(db: PrismaClient, actor: StaffOrParty, id: string, input: ProposalInput, now: Date) {
  if (actor.role !== 'BORROWER') return fail(403, 'Chỉ người vay mới có thể gửi đề xuất.');
  return db.$transaction(async (tx) => {
    const loan = await tx.sampleLoanRequest.findFirst({ where: { id, ...visibleTo(actor), settlementMode: 'TESTNET' }, include: detail });
    if (!loan) return fail(404, 'Không tìm thấy khoản vay của bạn.');
    const today = calendar(now);
    const state = ledgerState(loan, now);
    if (!state) return fail(409, 'Khoản vay chưa có lịch trả đầy đủ.');
    const replay = loan.restructureProposals.find((proposal) => proposal.clientRequestId === input.clientRequestId);
    const proposedSchedule = JSON.stringify(input.installments);
    if (replay) {
      if (replay.kind !== input.kind || replay.note !== input.note || replay.scheduleProposed !== proposedSchedule) {
        return fail(409, 'Mã yêu cầu đã được dùng cho đề xuất khác.');
      }
      return serializeProposal(replay, loan, state.fingerprint, today);
    }
    if (loan.status !== 'DISBURSED' || !loan.escrow?.lender.accountId || !state.currentSchedule.length) {
      return fail(409, 'Cần khoản vay đang trả nợ với người cho vay đã xác định.');
    }
    const active = loan.restructureProposals.find((proposal) => proposal.activeKey);
    if (active && !stale(active, loan, state.fingerprint, today)) return fail(409, 'Khoản vay đang có đề xuất chờ xác nhận.');
    validateSchedule(input, state.currentSchedule, today);
    if (active) {
      await tx.sampleRestructureProposal.update({
        where: { id: active.id }, data: { supersededAt: now, activeKey: null },
      });
    }
    const proposal = await tx.sampleRestructureProposal.create({
      data: {
        requestId: id, activeKey: id, ledgerFingerprint: state.fingerprint, proposedAt: now,
        clientRequestId: input.clientRequestId, kind: input.kind, note: input.note, scheduleProposed: proposedSchedule,
        scheduleBefore: JSON.stringify(state.currentSchedule), historyAtProposal: JSON.stringify(state.history),
      },
    });
    return serializeProposal(proposal, loan, state.fingerprint, today);
  }).catch(concurrentChange);
}

const confirmationFields = {
  BORROWER: 'borrowerConfirmedAt', LENDER: 'lenderConfirmedAt', RISK_MANAGER: 'managerConfirmedAt',
} as const;

export async function confirmRestructure(db: PrismaClient, actor: StaffOrParty, id: string, now: Date) {
  return db.$transaction(async (tx) => {
    const loan = await tx.sampleLoanRequest.findFirst({
      where: { ...visibleTo(actor), restructureProposals: { some: { id } }, settlementMode: 'TESTNET' },
      include: detail,
    });
    const proposal = loan?.restructureProposals.find((item) => item.id === id);
    if (!loan || !proposal) return fail(404, 'Không tìm thấy đề xuất cho tài khoản này.');
    const timeField = confirmationFields[actor.role];
    const today = calendar(now);
    const state = ledgerState(loan, now);
    if (!state) return fail(409, 'Khoản vay chưa có lịch trả đầy đủ.');
    if (proposal[timeField]) return serializeProposal(proposal, loan, state.fingerprint, today);
    if (!proposal.activeKey || stale(proposal, loan, state.fingerprint, today)) {
      return fail(409, 'Dữ liệu trả nợ hoặc thời hạn đã thay đổi. Người vay cần gửi đề xuất mới.');
    }
    const stamp = await tx.sampleRestructureProposal.updateMany({
      where: { id, activeKey: loan.id, [timeField]: null },
      data: { [timeField]: now, ...(actor.role === 'RISK_MANAGER' ? { managerAccountId: actor.id } : {}) },
    });
    if (!stamp.count) return fail(409, 'Đề xuất vừa thay đổi. Hãy tải lại.');
    const confirmed = await tx.sampleRestructureProposal.findUniqueOrThrow({ where: { id } });
    if (!confirmed.borrowerConfirmedAt || !confirmed.lenderConfirmedAt || !confirmed.managerConfirmedAt) {
      return serializeProposal(confirmed, loan, state.fingerprint, today);
    }
    const applied = await tx.sampleRestructureProposal.update({
      where: { id, activeKey: loan.id },
      data: {
        activeKey: null, appliedAt: now, appliedRevision: (state.lastApplied?.appliedRevision ?? 0) + 1,
        historyAtApplication: JSON.stringify(state.history),
      },
    });
    return serializeProposal(applied, loan, state.fingerprint, today);
  }).catch(concurrentChange);
}
