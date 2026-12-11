import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { testnetEscrowActions, type PublicAccountRole, type TestnetEscrowAction } from '@stellar-p2p/shared';
import { z } from 'zod';
import { fail } from './sampleRouteSupport.js';
import { TestnetEscrowRpc, type EscrowTerms } from './testnetEscrowRpc.js';
import type { TestnetReputation } from './testnetReputation.js';

export const chainPrepareInput = z.object({
  action: z.enum(testnetEscrowActions),
  expectedVersion: z.number().int().positive(),
  confirmTerms: z.literal(true).optional(),
  installment: z.number().int().min(1).max(6).optional(),
}).strict().refine((input) => (input.action === 'REPAY') === (input.installment !== undefined));

export const chainSubmitInput = z.object({
  action: z.enum(testnetEscrowActions),
  signedXdr: z.string().min(20).max(32_000),
}).strict();

export interface EscrowActor {
  id: string;
  walletAddress: string | null;
  loanRole?: PublicAccountRole;
}

const signerRole: Record<TestnetEscrowAction, PublicAccountRole> = {
  FUND: 'LENDER', DISBURSE: 'BORROWER', CANCEL: 'BORROWER', REFUND: 'LENDER', REPAY: 'BORROWER',
};

function wallet(actor: EscrowActor, action: TestnetEscrowAction) {
  if (actor.loanRole !== signerRole[action]) return fail(403, 'Tài khoản không có quyền ký giao dịch này.');
  return actor.walletAddress ?? fail(403, 'Hãy liên kết ví Stellar Testnet để ký giao dịch.');
}

const checkedBorrower = { include: { account: { select: { walletAddress: true } } } } as const;
export const escrowInstallments = { orderBy: { number: 'asc' } } as const;

export class TestnetLoanEscrow {
  constructor(private readonly db: PrismaClient,
    private readonly rpc: Pick<TestnetEscrowRpc, 'deployment' | 'inspect' | 'prepare' | 'submit' | 'confirmed'>,
    private readonly reputation?: Pick<TestnetReputation, 'sync' | 'requireEligible'>,
  ) {}

  get deployment() { return this.rpc.deployment; }

  private terms(record: Omit<EscrowTerms, 'principal'> & { contractId: string }, principal: number): EscrowTerms {
    if (record.contractId !== this.deployment.contractId) {
      return fail(503, 'Hãy kết nối đúng hợp đồng đã dùng cho khoản vay này.');
    }
    return {
      loanKey: record.loanKey, offerHash: record.offerHash, principal,
      borrowerAddress: record.borrowerAddress, lenderAddress: record.lenderAddress,
      installments: record.installments,
    };
  }

  async reconcileFor(caseId: string) {
    const loans = await this.db.testnetEscrow.findMany({
      where: {
        contractId: this.deployment.contractId,
        OR: [{ lenderCaseId: caseId }, { request: { borrowerCaseId: caseId } }],
        AND: [{ OR: [
          { request: { status: { in: ['RESERVED', 'FUNDED', 'DISBURSED', 'REFUND_PENDING'] } } },
          { pendingHash: { not: null }, pendingUntil: { gt: new Date(Date.now() - 600_000) } },
        ] }],
      },
      select: { requestId: true },
    });
    // An unavailable RPC must not hide a previously confirmed loan or unlock a reservation.
    await Promise.allSettled(loans.map(({ requestId }) => this.reconcile(requestId)));
  }

  async reconcileAll() {
    const loans = await this.db.testnetEscrow.findMany({
      where: {
        contractId: this.deployment.contractId,
        OR: [
          { request: { status: { in: ['RESERVED', 'FUNDED', 'DISBURSED', 'REFUND_PENDING'] } } },
          { pendingHash: { not: null }, pendingUntil: { gt: new Date(Date.now() - 600_000) } },
        ],
      },
      select: { requestId: true },
    });
    const results = await Promise.allSettled(loans.map(({ requestId }) => this.reconcile(requestId)));
    const failed = results.filter((entry) => entry.status === 'rejected').length;
    return { checked: loans.length, succeeded: loans.length - failed, failed };
  }

  async reconcile(requestId: string) {
    const active = await this.db.testnetEscrow.findUnique({
      where: { requestId }, include: { request: true, installments: escrowInstallments },
    });
    if (!active || ((active.settledAt || active.refundedAt) && !active.pendingHash)) return;
    const { time, snapshot } = await this.rpc.inspect(this.terms(active, active.request.principal));
    if (!snapshot) {
      if (active.fundedAt) return fail(502, 'Chưa truy xuất được khoản vốn đã xác nhận trên Testnet.');
      if (active.request.reservationDeadline && time >= active.request.reservationDeadline &&
          (!active.pendingHash || (active.pendingUntil && time > active.pendingUntil))) {
        await this.db.testnetEscrow.deleteMany({
          where: { requestId, loanKey: active.loanKey, fundedAt: null, pendingHash: active.pendingHash },
        });
      }
      return time;
    }

    const { phase, fundedAt, acceptUntil, disbursedAt, settledAt, paidAt } = snapshot;
    const status = phase === 'Settled' ? 'SETTLED' : phase === 'Disbursed' ? 'DISBURSED'
      : phase === 'Refunded' ? 'REFUNDED' : time >= acceptUntil ? 'REFUND_PENDING' : 'FUNDED';
    if (active.request.status === 'REFUND_PENDING' && status === 'FUNDED') return;
    const alreadyPaid = active.installments.filter((entry) => entry.paidAt).length;
    if (paidAt.length < alreadyPaid) return;
    const pendingPayment = active.pendingAction === 'REPAY' ? active.pendingInstallment : null;
    const actionMatches = active.pendingAction === 'FUND' || (Boolean(disbursedAt) && active.pendingAction === 'DISBURSE')
      || (status === 'REFUNDED' && (active.pendingAction === 'CANCEL' || active.pendingAction === 'REFUND'))
      || Boolean(pendingPayment && pendingPayment <= paidAt.length);
    const confirmed = actionMatches && active.pendingHash ? await this.rpc.confirmed(active.pendingHash).catch(() => false) : false;
    const hash = confirmed ? active.pendingHash : null;
    if (active.request.status === status && paidAt.length === alreadyPaid && !hash) return;
    const saved = await this.db.$transaction(async (tx) => {
      const updated = await tx.sampleLoanRequest.updateMany({
        where: { id: requestId, version: active.request.version, escrow: { loanKey: active.loanKey } },
        data: {
          status, reservedByCaseId: null, reservedAt: null, reservationDeadline: null,
          ...(status === 'REFUNDED' || status === 'SETTLED' ? { activeBorrowerKey: null } : {}),
          version: { increment: 1 },
        },
      });
      if (!updated.count) return;
      await tx.testnetEscrow.update({
        where: { requestId },
        data: {
          fundedAt, acceptUntil,
          disbursedAt,
          refundedAt: status === 'REFUNDED' ? settledAt : null,
          settledAt: status === 'SETTLED' ? settledAt : null,
          fundHash: active.fundHash ?? (active.pendingAction === 'FUND' ? hash : null),
          disburseHash: disbursedAt && active.pendingAction === 'DISBURSE' ? hash ?? active.disburseHash : active.disburseHash,
          refundHash: status === 'REFUNDED' && (active.pendingAction === 'REFUND' || active.pendingAction === 'CANCEL') ? hash : active.refundHash,
        },
      });
      for (const [index, paid] of paidAt.entries()) {
        const installment = active.installments[index]!;
        const txHash = installment.number === pendingPayment ? hash : null;
        if (!installment.paidAt || (txHash && !installment.transactionHash)) {
          await tx.testnetInstallment.update({
            where: { requestId_number: { requestId, number: installment.number } },
            data: { paidAt: paid, ...(txHash ? { transactionHash: txHash } : {}) },
          });
        }
      }
      if (hash) {
        await tx.testnetEscrow.updateMany({
          where: { requestId, pendingHash: hash },
          data: { pendingHash: null, pendingAction: null, pendingUntil: null, pendingInstallment: null },
        });
      }
      return true;
    });
    if (saved && paidAt.length > alreadyPaid) {
      void this.reputation?.sync(active.request.borrowerCaseId, time).catch(() => {
        // Ledger payments remain confirmed while the current proof can be synced on retry.
        console.warn('[Reputation] Chưa thể cập nhật chứng thực sau kỳ trả.');
      });
    }
    return time;
  }

  async prepare(
    requestId: string,
    actor: EscrowActor,
    input: z.infer<typeof chainPrepareInput>,
    now: Date,
    checkFunding: (request: {
      borrower: { id: string; applicantId: string; status: string; updatedAt: Date; assessmentPolicy: string | null; incomeEvidence: string | null; accountId: string | null };
      principal: number;
      termMonths: number;
      annualRateBps: number;
    }) => Promise<EscrowTerms['installments']>,
    checkDisbursement: (requestId: string, expectedVersion: number) => Promise<void>,
  ) {
    const source = wallet(actor, input.action);
    await this.reconcile(requestId);
    const row = await this.db.sampleLoanRequest.findUnique({
      where: { id: requestId }, include: { escrow: { include: { installments: escrowInstallments } }, borrower: checkedBorrower },
    });
    if (!row || row.settlementMode !== 'TESTNET') return fail(404, 'Không tìm thấy khoản vay Stellar Testnet.');
    if (row.version !== input.expectedVersion) return fail(409, 'Trạng thái vừa thay đổi. Hãy tải lại yêu cầu vay.');

    let escrow = row.escrow;
    let end: Date | null;
    if (input.action === 'FUND') {
      if (row.status !== 'RESERVED' || row.reservedByCaseId !== actor.id || !row.reservationDeadline ||
          !row.fundingDeadline || !input.confirmTerms) {
        return fail(409, 'Cần giữ chỗ còn hiệu lực và xác nhận điều khoản trước khi ký.');
      }
      end = new Date(Math.min(row.reservationDeadline.getTime(), row.fundingDeadline.getTime()));
      if (end <= now) return fail(409, 'Thời hạn giữ chỗ đã hết.');
      const borrowerAddress = row.borrower.account?.walletAddress;
      if (!borrowerAddress || borrowerAddress === source) return fail(409, 'Cần hai ví Stellar khác nhau đã xác minh.');
      const schedule = await checkFunding(row);
      if (!escrow) {
        const next = {
          loanKey: randomBytes(16).toString('hex'), contractId: this.deployment.contractId,
          borrowerAddress, lenderAddress: source, lenderCaseId: actor.id,
          offerHash: createHash('sha256').update(JSON.stringify([row.id, row.principal, row.termMonths, row.annualRateBps])).digest('hex'),
        };
        escrow = await this.db.$transaction(async (tx) => {
          const reservation = await tx.sampleLoanRequest.findFirst({
            where: { id: requestId, version: row.version, status: 'RESERVED', reservedByCaseId: actor.id },
          });
          if (!reservation || !reservation.reservationDeadline || reservation.reservationDeadline <= new Date()) {
            return fail(409, 'Giữ chỗ vừa thay đổi. Hãy tải lại.');
          }
          return tx.testnetEscrow.upsert({
            where: { requestId }, update: {}, include: { installments: escrowInstallments },
            create: {
              requestId, ...next, installments: { create: schedule.map((item, index) => ({ ...item, number: index + 1 })) },
            },
          });
        });
      }
      if (escrow.lenderCaseId !== actor.id || escrow.lenderAddress !== source) return fail(403, 'Yêu cầu đang giữ chỗ cho ví khác.');
    } else {
      if (!escrow?.fundedAt || !escrow.acceptUntil) return fail(409, 'Stellar chưa xác nhận khoản vốn.');
      end = null;
      if (input.action === 'REFUND') {
        if (actor.id !== escrow.lenderCaseId || source !== escrow.lenderAddress) return fail(403, 'Chỉ ví đã cấp vốn mới có thể yêu cầu hoàn vốn từ ứng dụng.');
        if (row.status !== 'REFUND_PENDING') return fail(409, 'Khoản vay chưa đến hạn hoàn vốn.');
        if (now < escrow.acceptUntil) return fail(409, 'Người cho vay có thể yêu cầu hoàn vốn sau thời hạn xác nhận giải ngân.');
      } else {
        if (actor.id !== row.borrowerCaseId || source !== escrow.borrowerAddress) return fail(403, 'Chỉ ví người vay đã liên kết mới có thể ký.');
        if (input.action === 'REPAY') {
          if (row.status !== 'DISBURSED') return fail(409, 'Chỉ thanh toán khi khoản vay đang trả nợ.');
          if (!input.confirmTerms) return fail(400, 'Hãy xác nhận số tiền kỳ trả trước khi ký.');
          const next = escrow.installments.find((item) => !item.paidAt);
          if (!next || input.installment !== next.number) return fail(409, 'Chỉ có thể ký trả kỳ chưa thanh toán tiếp theo.');
        } else if (input.action === 'CANCEL') {
          if (row.status !== 'FUNDED' && !(row.status === 'REFUND_PENDING' && row.refundLimit !== null)) {
            return fail(409, 'Khoản vay không còn ở trạng thái có thể hủy.');
          }
        } else if (row.status !== 'FUNDED') {
          return fail(409, 'Khoản vay đã xử lý hoặc đã đến hạn hoàn vốn.');
        } else if (input.action === 'DISBURSE') {
          if (!input.confirmTerms) return fail(400, 'Hãy xác nhận nhận vốn trước khi ký.');
          await checkDisbursement(row.id, row.version);
          end = escrow.acceptUntil;
        }
      }
    }

    const until = new Date(Math.min(now.getTime() + 120_000, end?.getTime() ?? Number.POSITIVE_INFINITY));
    const terms = this.terms(escrow, row.principal);
    const prepared = await this.rpc.prepare(input.action, source, terms, until, input.installment);
    const saved = await this.db.testnetEscrow.updateMany({
      where: {
        requestId, loanKey: escrow.loanKey, request: { version: row.version },
        ...(input.action === 'FUND' ? { OR: [{ pendingUntil: null }, { pendingUntil: { lte: until } }] } : {}),
      },
      data: {
        pendingAction: input.action, pendingHash: prepared.hash, pendingUntil: until,
        pendingInstallment: input.action === 'REPAY' ? input.installment : null,
      },
    });
    if (!saved.count) return fail(409, 'Khoản vay vừa thay đổi. Hãy tải lại.');
    const destination = input.action === 'FUND' ? this.deployment.contractId
      : input.action === 'DISBURSE' ? terms.borrowerAddress : terms.lenderAddress;
    return { ...prepared, address: source, destination, expiresAt: until.toISOString() };
  }

  async submit(requestId: string, actor: EscrowActor, input: z.infer<typeof chainSubmitInput>,
    checkDisbursement: (requestId: string, expectedVersion: number) => Promise<void>,
  ) {
    const source = wallet(actor, input.action);
    if (input.action === 'DISBURSE') await this.reconcile(requestId);
    const pending = await this.db.testnetEscrow.findUnique({ where: { requestId }, include: { request: true } });
    if (!pending || pending.pendingAction !== input.action || !pending.pendingHash) {
      return fail(409, 'Giao dịch đã đổi hoặc đã được xác nhận. Hãy tải lại.');
    }
    if (input.action === 'FUND' || input.action === 'REFUND') {
      if (actor.id !== pending.lenderCaseId || source !== pending.lenderAddress) return fail(403, 'Không đúng người cấp vốn.');
    } else if (actor.id !== pending.request.borrowerCaseId || source !== pending.borrowerAddress) {
      return fail(403, 'Không đúng người vay.');
    }
    if (input.action === 'DISBURSE') await checkDisbursement(requestId, pending.request.version);
    if (input.action === 'FUND') {
      await this.reputation?.requireEligible(
        pending.request.borrowerCaseId, new Date(), pending.request.principal, pending.request.termMonths,
      );
    }
    const accepted = await this.rpc.submit(input.signedXdr, pending.pendingHash);
    await this.reconcile(requestId).catch(() => undefined);
    if (!accepted) return fail(409, 'Stellar chưa chấp nhận giao dịch. Hãy tải lại trước khi ký lại.');
    return { hash: pending.pendingHash };
  }
}
