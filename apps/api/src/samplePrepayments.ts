import type { Prisma, PrismaClient } from '@prisma/client';
import {
  simulatePrepayment, type PrepaymentSchedule, type SamplePrepaymentPayment, type SamplePrepaymentRevision,
} from '@stellar-p2p/shared';
import { z } from 'zod';
import { settlementDueDate } from './sampleRepaymentEvidence.js';
import { fail } from './sampleRouteSupport.js';

export const prepaymentInput = z.object({
  expectedVersion: z.number().int().nonnegative().max(2_147_483_646),
  clientRequestId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();

const vietnamDate = (date: Date) => new Date(date.getTime() + 7 * 60 * 60 * 1_000).toISOString().slice(0, 10);

async function load(db: Prisma.TransactionClient, id: string, borrowerCaseId: string) {
  const loan = await db.sampleLoanRequest.findFirst({
    where: { id, borrowerCaseId, settlementMode: 'TESTNET' },
    select: {
      status: true, termMonths: true, annualRateBps: true,
      escrow: { select: { disbursedAt: true, installments: { orderBy: { number: 'asc' } } } },
      prepaymentRevisions: { orderBy: { version: 'asc' } },
    },
  });
  if (!loan) return fail(404, 'Không tìm thấy khoản vay của phiên này.');
  return loan;
}

function originalSchedule(loan: Awaited<ReturnType<typeof load>>): PrepaymentSchedule {
  const disbursedAt = loan.escrow?.disbursedAt;
  if (!disbursedAt || !loan.escrow || loan.escrow.installments.length !== loan.termMonths || loan.status !== 'DISBURSED') {
    return fail(409, 'Khoản vay cần đã giải ngân và có lịch trả đầy đủ để bắt đầu mô phỏng.');
  }
  let asOf = vietnamDate(disbursedAt);
  let accruedThrough = asOf;
  const installments = loan.escrow.installments.map(({ number, principal, interest, paidAt }) => {
    const dueDate = settlementDueDate(disbursedAt, number);
    if (paidAt) {
      const paidOn = vietnamDate(paidAt);
      if (paidOn > asOf) asOf = paidOn;
      if (dueDate > accruedThrough) accruedThrough = dueDate;
    }
    return { number, dueDate, principal, interest, paidPrincipal: paidAt ? principal : 0, paidInterest: paidAt ? interest : 0 };
  });
  if (asOf > accruedThrough) accruedThrough = asOf;
  return { annualRateBps: loan.annualRateBps, asOf, accruedThrough, carriedInterest: 0, installments };
}

function readRevision(row: { version: number; scheduleData: string; paymentData: string | null }): SamplePrepaymentRevision {
  return {
    version: row.version,
    schedule: JSON.parse(row.scheduleData) as PrepaymentSchedule,
    payment: row.paymentData ? JSON.parse(row.paymentData) as SamplePrepaymentPayment : null,
  };
}

export async function readPrepayments(db: PrismaClient, id: string, borrowerCaseId: string): Promise<SamplePrepaymentRevision[]> {
  const loan = await load(db, id, borrowerCaseId);
  if (loan.prepaymentRevisions.length) return loan.prepaymentRevisions.map(readRevision);
  return [{ version: 0, schedule: originalSchedule(loan), payment: null }];
}

export async function recordPrepayment(db: PrismaClient, id: string, borrowerCaseId: string, input: z.infer<typeof prepaymentInput>) {
  return db.$transaction(async (tx) => {
    const loan = await load(tx, id, borrowerCaseId);
    const history = loan.prepaymentRevisions.map(readRevision);
    const replay = loan.prepaymentRevisions.find((row) => row.clientRequestId === input.clientRequestId);
    if (replay) {
      const { payment } = readRevision(replay);
      if (payment?.date !== input.date || payment.amount !== input.amount || replay.version !== input.expectedVersion + 1) {
        return fail(409, 'Mã yêu cầu đã được dùng cho một khoản trả thêm khác.');
      }
      return history;
    }
    if (loan.status !== 'DISBURSED') return fail(409, 'Chỉ lưu mô phỏng mới cho khoản đang trả nợ.');
    const current = history.at(-1) ?? { version: 0, schedule: originalSchedule(loan), payment: null };
    if (current.version !== input.expectedVersion) return fail(409, 'Lịch mô phỏng đã thay đổi. Hãy tải lại.');

    let calculated: ReturnType<typeof simulatePrepayment>;
    try {
      calculated = simulatePrepayment(current.schedule, input.date, input.amount);
    } catch (error) {
      return fail(400, error instanceof Error ? error.message : 'Không tính được khoản trả thêm.');
    }
    if (!history.length) {
      await tx.samplePrepaymentRevision.create({ data: { requestId: id, version: 0, scheduleData: JSON.stringify(current.schedule) } });
      history.push(current);
    }
    const next = await tx.samplePrepaymentRevision.create({ data: {
      requestId: id, version: current.version + 1, clientRequestId: input.clientRequestId,
      scheduleData: JSON.stringify(calculated.schedule), paymentData: JSON.stringify(calculated.payment),
    } });
    return [...history, readRevision(next)];
  }).catch((error: unknown) => {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'P2002' || code === 'P2034' || code === 'P2028') return fail(409, 'Lịch mô phỏng vừa thay đổi. Hãy tải lại.');
    throw error;
  });
}
