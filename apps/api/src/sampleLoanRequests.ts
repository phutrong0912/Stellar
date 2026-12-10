import { Router, type Request } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  installmentDate, quoteTestLoan, sampleLoanPurposes,
  SAMPLE_FUNDING_WINDOW_MS, SAMPLE_RESERVATION_WINDOW_MS,
  SAMPLE_CONFIRMATION_WINDOW_MS, SAMPLE_WALLET_OPENING_BALANCE,
  type PublicAccountRole, type SampleLoanPreview, type SampleLoanOverview, type SampleLoanRequest, type SampleLoanStatus, type SampleLoanPurpose,
} from '@stellar-p2p/shared';
import { endpoint, fail } from './sampleRouteSupport.js';
import { chainPrepareInput, chainSubmitInput, escrowInstallments, type TestnetLoanEscrow } from './testnetLoanEscrow.js';
import { evaluatedProfile } from './sampleProfiles.js';

type Actor = {
  id: string;
  accountId: string | null;
  applicantId: string;
  status: string;
  assessmentPolicy: string | null;
  updatedAt: Date;
  loanRole?: PublicAccountRole;
  walletAddress?: string | null;
};
const loanTerms = z.object({
  principal: z.number().int().min(500_000).max(10_000_000).multipleOf(1_000),
  termMonths: z.number().int().min(1).max(6),
}).strict();
const draftInput = loanTerms.extend({ clientRequestId: z.string().uuid(), purpose: z.enum(sampleLoanPurposes) });
const versionInput = z.object({ expectedVersion: z.number().int().positive() });
const includeDetails = {
  borrower: { select: { name: true, applicantId: true, accountId: true, assessmentPolicy: true } },
  funding: true,
  escrow: { include: { installments: escrowInstallments } },
} as const;
type StoredRequest = Prisma.SampleLoanRequestGetPayload<{ include: typeof includeDetails }>;
type DraftTerms = Pick<z.infer<typeof draftInput>, 'principal' | 'termMonths'>;

const SAMPLE_CERTIFICATE_VALID_MS = 30 * 24 * 60 * 60 * 1000;

function certificateIsValid(actor: Actor, now: Date): boolean {
  return now.getTime() < actor.updatedAt.getTime() + SAMPLE_CERTIFICATE_VALID_MS;
}

function previewTerms(actor: Actor, input: DraftTerms, now: Date) {
  const profile = evaluatedProfile(actor.applicantId, input.termMonths, actor.assessmentPolicy);
  if (!profile) return fail(409, 'Hồ sơ mẫu chưa có đủ dữ liệu chấm điểm.');
  if (!certificateIsValid(actor, now)) return fail(409, 'Kết quả xác minh mẫu đã hết hạn.');
  if (profile.assessment.grade !== 'A') return fail(409, 'Hồ sơ mẫu chưa đủ điều kiện đăng yêu cầu.');
  return quoteTestLoan({
    ...profile.evidence, disbursedOn: profile.evidence.assessedOn,
    grade: profile.assessment.grade, principal: BigInt(input.principal),
  });
}

function validateTerms(actor: Actor, input: DraftTerms, now: Date): number {
  const quote = previewTerms(actor, input, now);
  if (quote.reason || quote.annualRateBps === null) {
    return fail(409, quote.estimatedLimit === null ? 'Hạn mức dưới mức vay tối thiểu.'
      : `Điều khoản vượt khả năng trả nợ. Hạn mức mẫu ${quote.estimatedLimit} tVND.`);
  }
  return quote.annualRateBps;
}

function sameIdentity(record: StoredRequest, actor: Actor): boolean {
  return actor.accountId ? record.borrowerCaseId === actor.id : record.borrower.applicantId === actor.applicantId;
}

function serialize(record: StoredRequest, actor: Actor): SampleLoanRequest {
  const profile = evaluatedProfile(record.borrower.applicantId, record.termMonths, record.borrower.assessmentPolicy);
  const disbursedOn = record.escrow?.disbursedAt
    ? new Date(record.escrow.disbursedAt.getTime() + 7 * 60 * 60 * 1_000)
    : null;
  return {
    id: record.id, version: record.version, borrower: record.borrower.name,
    status: record.status as SampleLoanStatus, purpose: record.purpose as SampleLoanPurpose,
    principal: record.principal, termMonths: record.termMonths, annualRateBps: record.annualRateBps,
    settlementMode: record.settlementMode === 'TESTNET' ? 'TESTNET' : 'MOCK',
    escrow: record.escrow ? {
      contractId: record.escrow.contractId,
      fundedAt: record.escrow.fundedAt?.toISOString() ?? null,
      acceptUntil: record.escrow.acceptUntil?.toISOString() ?? null,
      disbursedAt: record.escrow.disbursedAt?.toISOString() ?? null,
      refundedAt: record.escrow.refundedAt?.toISOString() ?? null,
      settledAt: record.escrow.settledAt?.toISOString() ?? null,
      installments: record.escrow.installments.map((item) => ({
        number: item.number, principal: item.principal, interest: item.interest,
        dueDate: disbursedOn ? installmentDate(disbursedOn, item.number) : null,
        paidAt: item.paidAt?.toISOString() ?? null, transactionHash: item.transactionHash,
      })),
      fundHash: record.escrow.fundHash, disburseHash: record.escrow.disburseHash, refundHash: record.escrow.refundHash,
      needsReconciliation: !record.escrow.settledAt && !record.escrow.refundedAt &&
        Boolean(record.escrow.pendingHash && record.escrow.pendingUntil && record.escrow.pendingUntil.getTime() > Date.now()),
    } : null,
    assessment: profile ? { score: profile.assessment.score, grade: profile.assessment.grade } : null,
    fundingDeadline: record.fundingDeadline?.toISOString() ?? null,
    reservationDeadline: record.reservationDeadline?.toISOString() ?? null,
    funding: record.funding ? {
      principal: record.funding.principal,
      fundedAt: record.funding.fundedAt.toISOString(),
      confirmationDeadline: record.funding.confirmationDeadline.toISOString(),
      refundedAt: record.funding.refundedAt?.toISOString() ?? null,
    } : null,
    isMine: record.borrowerCaseId === actor.id,
    belongsToMyIdentity: sameIdentity(record, actor),
    isReservedByMe: record.reservedByCaseId === actor.id,
  };
}

const clearReservation = { reservedByCaseId: null, reservedAt: null, reservationDeadline: null };

async function refreshDeadlines(tx: Prisma.TransactionClient, now: Date) {
  await tx.sampleLoanRequest.updateMany({
    where: { status: { in: ['OPEN_FOR_FUNDING', 'RESERVED'] }, fundingDeadline: { lte: now }, escrow: null },
    data: { status: 'EXPIRED', activeBorrowerKey: null, ...clearReservation, version: { increment: 1 } },
  });
  await tx.sampleLoanRequest.updateMany({
    where: { status: 'RESERVED', fundingDeadline: { gt: now }, reservationDeadline: { lte: now }, escrow: null },
    data: { status: 'OPEN_FOR_FUNDING', ...clearReservation, version: { increment: 1 } },
  });
  await tx.sampleLoanRequest.updateMany({
    where: { status: 'FUNDED', funding: { confirmationDeadline: { lte: now } } },
    data: { status: 'REFUND_PENDING', version: { increment: 1 } },
  });
}

function uniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export function sampleLoanRequestsRouter(
  db: PrismaClient, getActor: (req: Request, intent?: PublicAccountRole, requireWallet?: boolean) => Promise<Actor>, clock = () => new Date(), escrow?: TestnetLoanEscrow,
): Router {
  const router = Router();
  const settlementMode = escrow ? 'TESTNET' : 'MOCK';
  async function verifiedActor(req: Request, intent?: PublicAccountRole, requireWallet = false): Promise<Actor> {
    const actor = await getActor(req, intent, requireWallet);
    if (actor.loanRole !== 'LENDER' && actor.status !== 'VERIFIED') fail(403, 'Cần hồ sơ mẫu đã xác minh.');
    return actor;
  }

  function requestId(req: Request): string {
    return z.string().uuid().parse(req.params['id']);
  }

  async function owned(tx: Prisma.TransactionClient, id: string, actor: Actor) {
    const record = await tx.sampleLoanRequest.findFirst({
      where: { id, borrowerCaseId: actor.id }, include: includeDetails,
    });
    return record ?? fail(404, 'Không tìm thấy yêu cầu vay của phiên này.');
  }

  router.get('/', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    await escrow?.reconcileFor(actor.id);
    const data = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const canBorrow = actor.loanRole !== 'LENDER';
      const canLend = actor.loanRole !== 'BORROWER';
      const [mine, marketplace, lending, wallet] = await Promise.all([
        canBorrow ? tx.sampleLoanRequest.findMany({
          where: { borrowerCaseId: actor.id }, include: includeDetails, orderBy: { createdAt: 'desc' },
        }) : [],
        canLend ? tx.sampleLoanRequest.findMany({
          where: {
            status: { in: ['OPEN_FOR_FUNDING', 'RESERVED'] }, settlementMode,
            borrower: { accountId: actor.accountId ? { not: null } : null },
          },
          include: includeDetails, orderBy: { publishedAt: 'desc' },
        }) : [],
        canLend ? tx.sampleLoanRequest.findMany({
          where: { OR: [
            { funding: { lenderCaseId: actor.id } },
            { escrow: { lenderCaseId: actor.id, fundedAt: { not: null } } },
          ] }, include: includeDetails,
          orderBy: { publishedAt: 'desc' },
        }) : [],
        canLend ? tx.sampleFundingWallet.findUnique({ where: { applicantId: actor.applicantId } }) : null,
      ]);
      return {
        mine: mine.map((record) => serialize(record, actor)),
        marketplace: marketplace.map((record) => serialize(record, actor)),
        lending: lending.map((record) => serialize(record, actor)),
        availableSampleFunds: canLend ? wallet?.available ?? SAMPLE_WALLET_OPENING_BALANCE : 0,
        testnet: escrow?.deployment ?? null,
        canPublish: canBorrow && certificateIsValid(actor, clock()) &&
          evaluatedProfile(actor.applicantId, 3, actor.assessmentPolicy)?.assessment.grade === 'A',
      } satisfies SampleLoanOverview;
    });
    res.json(data);
  }));

  router.post('/quote', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'BORROWER', true);
    const quote = previewTerms(actor, loanTerms.parse(req.body), clock());
    res.json({
      estimatedLimit: quote.estimatedLimit === null ? null : Number(quote.estimatedLimit),
      remainingCash: Number(quote.remainingCash),
      maxMonthlyPayment: Number(quote.maxMonthlyPayment),
      annualRateBps: quote.annualRateBps,
      totalInterest: quote.schedule ? Number(quote.schedule.totalInterest) : null,
      totalRepayable: quote.schedule ? Number(quote.schedule.totalRepayable) : null,
      installments: quote.schedule?.rows.map((row) => ({
        date: row.dueDate, principal: Number(row.principal), interest: Number(row.interest), total: Number(row.total),
      })) ?? [],
      reason: quote.reason,
    } satisfies SampleLoanPreview);
  }));

  router.post('/', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'BORROWER', true);
    const draft = draftInput.parse(req.body);
    const annualRateBps = validateTerms(actor, draft, clock());
    const where = { borrowerCaseId_clientRequestId: { borrowerCaseId: actor.id, clientRequestId: draft.clientRequestId } };
    const record = await db.sampleLoanRequest.upsert({
      where,
      create: { ...draft, borrowerCaseId: actor.id, annualRateBps, settlementMode },
      update: {}, include: includeDetails,
    }).catch((error: unknown) => {
      if (uniqueConflict(error)) return db.sampleLoanRequest.findUniqueOrThrow({ where, include: includeDetails });
      throw error;
    });
    if (record.principal !== draft.principal || record.termMonths !== draft.termMonths || record.purpose !== draft.purpose) {
      fail(409, 'Mã bản nháp đã được dùng cho điều khoản khác.');
    }
    res.json(serialize(record, actor));
  }));

  router.post('/:id/publish', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'BORROWER', true);
    const id = requestId(req);
    const { expectedVersion } = versionInput.extend({ confirmTerms: z.literal(true) }).strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await owned(tx, id, actor);
      if (current.settlementMode !== settlementMode) fail(409, 'Bản nháp này thuộc chế độ cấp vốn khác. Hãy tạo bản nháp mới.');
      if (current.publishedAt && current.status !== 'CANCELLED' && current.status !== 'EXPIRED') return current;
      if (current.status !== 'DRAFT' || current.version !== expectedVersion) fail(409, 'Bản nháp không còn ở trạng thái có thể đăng.');
      const now = clock();
      const annualRateBps = validateTerms(actor, current, now);
      if (annualRateBps !== current.annualRateBps) fail(409, 'Điều khoản đã đổi. Hãy tạo bản nháp mới.');
      return tx.sampleLoanRequest.update({
        where: { id, status: 'DRAFT', version: expectedVersion },
        data: {
          activeBorrowerKey: actor.accountId ?? actor.applicantId, status: 'OPEN_FOR_FUNDING', publishedAt: now,
          fundingDeadline: new Date(now.getTime() + SAMPLE_FUNDING_WINDOW_MS), version: { increment: 1 },
        },
        include: includeDetails,
      });
    }).catch((error: unknown) => {
      if (uniqueConflict(error)) fail(409, 'Định danh mẫu này đang có một yêu cầu vay đã đăng.');
      throw error;
    });
    res.json(serialize(record, actor));
  }));

  router.post('/:id/reserve', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'LENDER');
    const id = requestId(req);
    const { expectedVersion } = versionInput.strict().parse(req.body);
    await escrow?.reconcile(id);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await tx.sampleLoanRequest.findUnique({ where: { id }, include: includeDetails });
      if (!current || current.status === 'DRAFT' || current.settlementMode !== settlementMode || Boolean(current.borrower.accountId) !== Boolean(actor.accountId)) {
        return fail(404, 'Không tìm thấy yêu cầu đã đăng.');
      }
      if (current.settlementMode === 'TESTNET' && !actor.walletAddress) fail(403, 'Hãy liên kết ví Stellar Testnet trước khi giữ chỗ.');
      if (sameIdentity(current, actor)) fail(403, 'Không thể giữ chỗ yêu cầu của cùng định danh.');
      if (current.status === 'RESERVED' && current.reservedByCaseId === actor.id &&
          current.version === expectedVersion + 1) return current;

      const now = clock();
      const cutoff = current.fundingDeadline?.getTime() ?? 0;
      if (current.status !== 'OPEN_FOR_FUNDING' || current.version !== expectedVersion || cutoff <= now.getTime()) {
        fail(409, 'Yêu cầu vừa thay đổi, đã hết hạn hoặc đã có người giữ chỗ. Hãy tải lại.');
      }
      return tx.sampleLoanRequest.update({
        where: { id, status: 'OPEN_FOR_FUNDING', version: expectedVersion, fundingDeadline: { gt: now } },
        data: {
          status: 'RESERVED', reservedByCaseId: actor.id, reservedAt: now,
          reservationDeadline: new Date(Math.min(now.getTime() + SAMPLE_RESERVATION_WINDOW_MS, cutoff)),
          version: { increment: 1 },
        },
        include: includeDetails,
      });
    });
    res.json(serialize(record, actor));
  }));


  router.post('/:id/chain/prepare', endpoint(async (req, res) => {
    if (!escrow) return fail(503, 'Chưa cấu hình Escrow trên Stellar Testnet.');
    const actor = await verifiedActor(req);
    const now = clock();
    const result = await escrow.prepare(requestId(req), { ...actor, walletAddress: actor.walletAddress ?? null },
      chainPrepareInput.parse(req.body), now, (request) => {
        if (request.borrower.status !== 'VERIFIED') return fail(409, 'Hồ sơ vay chưa đủ điều kiện.');
        const quote = previewTerms(request.borrower, request, now);
        if (quote.annualRateBps !== request.annualRateBps || !quote.schedule) {
          return fail(409, 'Điều khoản vay chưa đủ điều kiện tại thời điểm kiểm tra.');
        }
        return quote.schedule.rows.map(({ principal, interest }) => ({ principal: Number(principal), interest: Number(interest) }));
      });
    res.json(result);
  }));

  router.post('/:id/chain/submit', endpoint(async (req, res) => {
    if (!escrow) return fail(503, 'Chưa cấu hình Escrow trên Stellar Testnet.');
    const actor = await verifiedActor(req);
    res.json(await escrow.submit(requestId(req), { ...actor, walletAddress: actor.walletAddress ?? null }, chainSubmitInput.parse(req.body)));
  }));

  router.post('/:id/fund', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'LENDER');
    const id = requestId(req);
    const { expectedVersion, principal } = versionInput.extend({
      principal: z.number().int().positive().max(10_000_000),
      confirmTerms: z.literal(true),
    }).strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await tx.sampleLoanRequest.findUnique({ where: { id }, include: includeDetails });
      if (!current || current.status === 'DRAFT') return fail(404, 'Không tìm thấy yêu cầu đã đăng.');
      if (current.settlementMode !== 'MOCK') return fail(409, 'Khoản này cần giao dịch Stellar Testnet.');
      if (current.funding) {
        if (current.funding.lenderCaseId !== actor.id) fail(403, 'Yêu cầu đã có người khóa vốn.');
        if (current.principal !== principal) fail(409, 'Số tiền phải đúng bằng toàn bộ khoản vay.');
        return current;
      }
      if (current.status !== 'RESERVED' || current.version !== expectedVersion) {
        fail(409, 'Yêu cầu hoặc lượt giữ chỗ đã thay đổi. Hãy tải lại.');
      }
      if (current.reservedByCaseId !== actor.id || sameIdentity(current, actor)) {
        fail(403, 'Chỉ phiên người cho vay đang giữ chỗ mới được khóa vốn.');
      }
      if (principal !== current.principal) fail(409, 'Số tiền phải đúng bằng toàn bộ khoản vay.');

      const now = clock();
      if ((current.reservationDeadline?.getTime() ?? 0) <= now.getTime() ||
          (current.fundingDeadline?.getTime() ?? 0) <= now.getTime()) {
        fail(409, 'Đã hết thời hạn khóa vốn.');
      }
      await tx.sampleFundingWallet.upsert({
        where: { applicantId: actor.applicantId }, update: {},
        create: { applicantId: actor.applicantId, available: SAMPLE_WALLET_OPENING_BALANCE },
      });
      const debit = await tx.sampleFundingWallet.updateMany({
        where: { applicantId: actor.applicantId, available: { gte: principal } },
        data: { available: { decrement: principal } },
      });
      if (debit.count !== 1) fail(409, 'Số dư mẫu không đủ để khóa toàn bộ vốn.');

      return tx.sampleLoanRequest.update({
        where: {
          id, status: 'RESERVED', version: expectedVersion,
          reservationDeadline: { gt: now }, fundingDeadline: { gt: now },
        },
        data: {
          status: 'FUNDED', ...clearReservation, version: { increment: 1 },
          funding: { create: {
            principal, fundedAt: now,
            confirmationDeadline: new Date(now.getTime() + SAMPLE_CONFIRMATION_WINDOW_MS),
            lender: { connect: { id: actor.id } },
            wallet: { connect: { applicantId: actor.applicantId } },
          } },
        },
        include: includeDetails,
      });
    });
    res.json(serialize(record, actor));
  }));

  router.post('/:id/refund', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'LENDER');
    const id = requestId(req);
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await tx.sampleLoanRequest.findUnique({ where: { id }, include: includeDetails });
      if (!current?.funding) return fail(404, 'Không tìm thấy khoản vốn đã khóa.');
      if (current.settlementMode !== 'MOCK') return fail(409, 'Khoản này cần giao dịch Stellar Testnet.');
      const funding = current.funding;
      if (funding.lenderCaseId !== actor.id) fail(403, 'Chỉ phiên đã khóa vốn mới được nhận hoàn vốn mẫu.');
      if (current.status === 'REFUNDED') return current;

      // A direct refund submitted at expiry may still carry the last FUNDED version.
      const expiredInThisCall = current.status === 'REFUND_PENDING' && current.version === expectedVersion + 1 &&
        funding.confirmationDeadline.getTime() <= clock().getTime();
      if (current.status !== 'REFUND_PENDING' || (current.version !== expectedVersion && !expiredInThisCall)) {
        fail(409, 'Khoản vốn chưa đến lúc hoàn hoặc đã thay đổi. Hãy tải lại.');
      }
      const refunded = await tx.sampleLoanFunding.updateMany({
        where: { requestId: id, refundedAt: null }, data: { refundedAt: clock() },
      });
      if (refunded.count !== 1) fail(409, 'Khoản vốn đã được hoàn.');
      const credit = await tx.sampleFundingWallet.updateMany({
        where: { applicantId: funding.lenderApplicantId, available: { lte: SAMPLE_WALLET_OPENING_BALANCE - funding.principal } },
        data: { available: { increment: funding.principal } },
      });
      if (credit.count !== 1) fail(409, 'Số dư mẫu không nhất quán. Hãy kiểm tra trước khi hoàn.');

      return tx.sampleLoanRequest.update({
        where: { id, version: current.version, status: 'REFUND_PENDING' },
        data: { status: 'REFUNDED', activeBorrowerKey: null, version: { increment: 1 } },
        include: includeDetails,
      });
    });
    res.json(serialize(record, actor));
  }));

  router.post('/:id/cancel', endpoint(async (req, res) => {
    const actor = await verifiedActor(req, 'BORROWER');
    const id = requestId(req);
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await owned(tx, id, actor);
      if (current.escrow) return fail(409, 'Hãy đối soát Stellar và dùng thao tác hủy của Escrow nếu đã cấp vốn.');
      if (current.status === 'CANCELLED' || current.status === 'REFUND_PENDING' || current.status === 'REFUNDED') return current;
      if (current.status === 'EXPIRED' || current.version !== expectedVersion) fail(409, 'Yêu cầu đã thay đổi. Hãy tải lại.');
      return tx.sampleLoanRequest.update({
        where: { id, version: expectedVersion },
        data: current.status === 'FUNDED'
          ? { status: 'REFUND_PENDING', version: { increment: 1 } }
          : { status: 'CANCELLED', activeBorrowerKey: null, ...clearReservation, version: { increment: 1 } },
        include: includeDetails,
      });
    });
    res.json(serialize(record, actor));
  }));
  return router;
}
