import { Router, type Request } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  assessTestCredit, quoteTestLoan, sampleSalary, sampleFreelance, sampleLoanPurposes,
  SAMPLE_FUNDING_WINDOW_MS, SAMPLE_RESERVATION_WINDOW_MS,
  type SampleLoanOverview, type SampleLoanRequest, type SampleLoanStatus, type SampleLoanPurpose,
} from '@stellar-p2p/shared';
import { endpoint, fail } from './sampleRouteSupport.js';

type Actor = { id: string; applicantId: string; status: string; updatedAt: Date };
const draftInput = z.object({
  clientRequestId: z.string().uuid(),
  purpose: z.enum(sampleLoanPurposes),
  principal: z.number().int().min(500_000).max(10_000_000).multipleOf(1_000),
  termMonths: z.number().int().min(1).max(6),
}).strict();
const versionInput = z.object({ expectedVersion: z.number().int().positive() });
const includeBorrower = { borrower: { select: { name: true, applicantId: true } } };
type StoredRequest = Prisma.SampleLoanRequestGetPayload<{ include: typeof includeBorrower }>;
type DraftTerms = Pick<z.infer<typeof draftInput>, 'principal' | 'termMonths'>;

function sampleFinances(identity: string) {
  return identity === 'salary-worker' ? sampleSalary : identity === 'independent-worker' ? sampleFreelance : null;
}

const SAMPLE_CERTIFICATE_VALID_MS = 30 * 24 * 60 * 60 * 1000;

function certificateIsValid(actor: Actor, now: Date): boolean {
  return sampleFinances(actor.applicantId) !== null &&
    now.getTime() < actor.updatedAt.getTime() + SAMPLE_CERTIFICATE_VALID_MS;
}

function validateTerms(actor: Actor, input: DraftTerms, now: Date): number {
  const fixture = sampleFinances(actor.applicantId);
  if (!fixture) return fail(409, 'Hồ sơ mẫu này chưa có tỷ lệ xác minh nguồn thu đã xác nhận.');
  if (!certificateIsValid(actor, now)) return fail(409, 'Chứng nhận mẫu đã hết hạn.');
  const evidence = { ...fixture, termMonths: input.termMonths,
    debtsByPeriod: Array.from({ length: input.termMonths }, () => fixture.debtsByPeriod[0] ?? null),
  };
  const assessment = assessTestCredit(evidence);
  // Only the named Fintech fixtures permit sample publishing. They carry explicit 100% verification.
  if (assessment.status !== 'SCORED' || assessment.grade !== 'A') {
    return fail(409, 'Hồ sơ mẫu chưa đủ điều kiện đăng yêu cầu.');
  }
  const quote = quoteTestLoan({
    ...evidence, disbursedOn: evidence.assessedOn, grade: assessment.grade, principal: BigInt(input.principal),
  });
  if (quote.reason || quote.annualRateBps === null) {
    return fail(409, quote.estimatedLimit === null ? 'Hạn mức dưới mức vay tối thiểu.'
      : `Điều khoản vượt khả năng trả nợ. Hạn mức mẫu: ${quote.estimatedLimit} tVND.`);
  }
  return quote.annualRateBps;
}

function serialize(record: StoredRequest, actor: Actor): SampleLoanRequest {
  return {
    id: record.id, version: record.version, borrower: record.borrower.name,
    status: record.status as SampleLoanStatus, purpose: record.purpose as SampleLoanPurpose,
    principal: record.principal, termMonths: record.termMonths, annualRateBps: record.annualRateBps,
    fundingDeadline: record.fundingDeadline?.toISOString() ?? null,
    reservationDeadline: record.reservationDeadline?.toISOString() ?? null,
    isMine: record.borrowerCaseId === actor.id,
    belongsToMyIdentity: record.borrower.applicantId === actor.applicantId,
    isReservedByMe: record.reservedByCaseId === actor.id,
  };
}

const clearReservation = { reservedByCaseId: null, reservedAt: null, reservationDeadline: null };

async function refreshDeadlines(tx: Prisma.TransactionClient, now: Date) {
  await tx.sampleLoanRequest.updateMany({
    where: { status: { in: ['OPEN_FOR_FUNDING', 'RESERVED'] }, fundingDeadline: { lte: now } },
    data: { status: 'EXPIRED', activeBorrowerKey: null, ...clearReservation, version: { increment: 1 } },
  });
  await tx.sampleLoanRequest.updateMany({
    where: { status: 'RESERVED', fundingDeadline: { gt: now }, reservationDeadline: { lte: now } },
    data: { status: 'OPEN_FOR_FUNDING', ...clearReservation, version: { increment: 1 } },
  });
}

function uniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export function sampleLoanRequestsRouter(
  db: PrismaClient, getOwned: (req: Request) => Promise<Actor>, clock = () => new Date(),
): Router {
  const router = Router();
  async function verifiedActor(req: Request): Promise<Actor> {
    const actor = await getOwned(req);
    if (actor.status !== 'VERIFIED') fail(403, 'Cần hồ sơ mẫu đã xác minh.');
    return actor;
  }

  function requestId(req: Request): string {
    return z.string().uuid().parse(req.params['id']);
  }

  async function owned(tx: Prisma.TransactionClient, id: string, actor: Actor) {
    const record = await tx.sampleLoanRequest.findFirst({
      where: { id, borrowerCaseId: actor.id }, include: includeBorrower,
    });
    return record ?? fail(404, 'Không tìm thấy yêu cầu vay của phiên này.');
  }

  router.get('/', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    const data = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const [mine, marketplace] = await Promise.all([
        tx.sampleLoanRequest.findMany({
          where: { borrowerCaseId: actor.id }, include: includeBorrower, orderBy: { createdAt: 'desc' },
        }),
        tx.sampleLoanRequest.findMany({
          where: { status: { in: ['OPEN_FOR_FUNDING', 'RESERVED'] } },
          include: includeBorrower, orderBy: { publishedAt: 'desc' },
        }),
      ]);
      return {
        mine: mine.map((record) => serialize(record, actor)),
        marketplace: marketplace.map((record) => serialize(record, actor)),
        canPublish: certificateIsValid(actor, clock()),
      } satisfies SampleLoanOverview;
    });
    res.json(data);
  }));

  router.post('/', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    const draft = draftInput.parse(req.body);
    const annualRateBps = validateTerms(actor, draft, clock());
    const where = { borrowerCaseId_clientRequestId: { borrowerCaseId: actor.id, clientRequestId: draft.clientRequestId } };
    const record = await db.sampleLoanRequest.upsert({
      where,
      create: { ...draft, borrowerCaseId: actor.id, annualRateBps },
      update: {}, include: includeBorrower,
    }).catch((error: unknown) => {
      if (uniqueConflict(error)) return db.sampleLoanRequest.findUniqueOrThrow({ where, include: includeBorrower });
      throw error;
    });
    if (record.principal !== draft.principal || record.termMonths !== draft.termMonths || record.purpose !== draft.purpose) {
      fail(409, 'Mã bản nháp đã được dùng cho điều khoản khác.');
    }
    res.json(serialize(record, actor));
  }));

  router.post('/:id/publish', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    const id = requestId(req);
    const { expectedVersion } = versionInput.extend({ confirmTerms: z.literal(true) }).strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await owned(tx, id, actor);
      if (current.status === 'OPEN_FOR_FUNDING' || current.status === 'RESERVED') return current;
      if (current.status !== 'DRAFT' || current.version !== expectedVersion) fail(409, 'Bản nháp không còn ở trạng thái có thể đăng.');
      const now = clock();
      const annualRateBps = validateTerms(actor, current, now);
      if (annualRateBps !== current.annualRateBps) fail(409, 'Điều khoản đã đổi. Hãy tạo bản nháp mới.');
      return tx.sampleLoanRequest.update({
        where: { id, status: 'DRAFT', version: expectedVersion },
        data: {
          activeBorrowerKey: actor.applicantId, status: 'OPEN_FOR_FUNDING', publishedAt: now,
          fundingDeadline: new Date(now.getTime() + SAMPLE_FUNDING_WINDOW_MS), version: { increment: 1 },
        },
        include: includeBorrower,
      });
    }).catch((error: unknown) => {
      if (uniqueConflict(error)) fail(409, 'Định danh mẫu này đang có một yêu cầu vay đã đăng.');
      throw error;
    });
    res.json(serialize(record, actor));
  }));

  router.post('/:id/reserve', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    const id = requestId(req);
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await tx.sampleLoanRequest.findUnique({ where: { id }, include: includeBorrower });
      if (!current || current.status === 'DRAFT') return fail(404, 'Không tìm thấy yêu cầu đã đăng.');
      if (current.borrower.applicantId === actor.applicantId) fail(403, 'Không thể giữ chỗ yêu cầu của cùng định danh.');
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
        include: includeBorrower,
      });
    });
    res.json(serialize(record, actor));
  }));

  router.post('/:id/cancel', endpoint(async (req, res) => {
    const actor = await verifiedActor(req);
    const id = requestId(req);
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await db.$transaction(async (tx) => {
      await refreshDeadlines(tx, clock());
      const current = await owned(tx, id, actor);
      if (current.status === 'CANCELLED') return current;
      if (current.status === 'EXPIRED' || current.version !== expectedVersion) fail(409, 'Yêu cầu đã thay đổi. Hãy tải lại.');
      return tx.sampleLoanRequest.update({
        where: { id, version: expectedVersion },
        data: { status: 'CANCELLED', activeBorrowerKey: null, ...clearReservation, version: { increment: 1 } },
        include: includeBorrower,
      });
    });
    res.json(serialize(record, actor));
  }));
  return router;
}
