import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z, ZodError } from 'zod';
import {
  sampleApplicantIds,
  sampleDocumentIds,
  type SampleCase,
  type SampleCaseStatus,
  type SampleCaseSummary,
  type SampleCatalog,
  type SampleDecision,
  type SampleEventAction,
} from '@stellar-p2p/shared';

const applicants: SampleCatalog['applicants'] = [
  { id: 'salary-worker', name: 'An (mẫu)', segment: 'Người hưởng lương' },
  { id: 'independent-worker', name: 'Bình (mẫu)', segment: 'Người làm tự do' },
  { id: 'small-business', name: 'Chi (mẫu)', segment: 'Hộ kinh doanh' },
];
const documents: SampleCatalog['documents'] = [
  { id: 'bank-statement', title: 'Sao kê mẫu', source: 'Ngân hàng giả lập', period: '08–10/2026' },
  { id: 'payroll', title: 'Bảng lương mẫu', source: 'Đơn vị sử dụng lao động giả lập', period: '10/2026' },
  { id: 'employment-contract', title: 'Hợp đồng lao động mẫu', source: 'Đơn vị sử dụng lao động giả lập', period: '2026' },
  { id: 'sales-invoice', title: 'Hóa đơn bán hàng mẫu', source: 'Đơn vị bán hàng giả lập', period: '10/2026' },
  { id: 'paid-order', title: 'Chứng từ thanh toán đơn hàng mẫu', source: 'Đối tác giả lập', period: '10/2026' },
  { id: 'utility-receipt', title: 'Biên lai điện nước mẫu', source: 'Đơn vị tiện ích giả lập', period: '10/2026' },
];

const versionInput = z.object({ expectedVersion: z.number().int().positive().max(2_147_483_646) });
const decisionInput = versionInput.extend({
  decision: z.enum(['REQUEST_INFO', 'VERIFY', 'REJECT']),
  note: z.string().trim().max(500).optional(),
}).strict();
const caseInclude = {
  documents: { orderBy: { addedVersion: 'asc' as const } },
  events: { orderBy: { version: 'asc' as const } },
};
type StoredCase = Prisma.SampleIntakeCaseGetPayload<{ include: typeof caseInclude }>;

class IntakeError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function fail(status: number, message: string): never {
  throw new IntakeError(status, message);
}

function bearer(req: Request): string {
  const token = req.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
  return token ?? fail(401, 'Cần mã truy cập hợp lệ.');
}

function digest(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

function serializeSummary(record: Pick<StoredCase, 'id' | 'name' | 'segment' | 'status' | 'version' | 'updatedAt'>): SampleCaseSummary {
  return {
    id: record.id,
    name: record.name,
    segment: record.segment,
    status: record.status as SampleCaseStatus,
    version: record.version,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function serialize(record: StoredCase): SampleCase {
  return {
    ...serializeSummary(record),
    supplementRequiredSince: record.supplementRequiredSince,
    documents: record.documents.map(({ id, templateId, title, source, period, status, addedVersion }) => ({
      id, templateId: templateId as SampleCase['documents'][number]['templateId'],
      title, source, period, status: status as SampleCase['documents'][number]['status'], addedVersion,
    })),
    history: record.events.map(({ version, actor, action, note, createdAt }) => ({
      version, actor: actor as SampleCase['history'][number]['actor'],
      action: action as SampleEventAction, note, createdAt: createdAt.toISOString(),
    })),
  };
}

function endpoint(handler: (req: Request, res: Parameters<RequestHandler>[1]) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch((error: unknown) => {
      if (error instanceof IntakeError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      if (error instanceof ZodError) {
        res.status(400).json({ message: 'Dữ liệu không hợp lệ. Kiểm tra nội dung và phiên bản hồ sơ.' });
        return;
      }
      next(error);
    });
  };
}

export function sampleOnboardingRouter(db: PrismaClient, reviewerToken: string | null): Router {
  const router = Router();
  const reviewerHash = reviewerToken ? digest(reviewerToken) : null;
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  function isReviewer(hash: Buffer): boolean {
    return reviewerHash !== null && timingSafeEqual(hash, reviewerHash);
  }

  function borrowerHash(req: Request): string {
    const hash = digest(bearer(req));
    if (isReviewer(hash)) fail(403, 'Dùng phiên người nộp để thao tác với hồ sơ.');
    return hash.toString('hex');
  }

  function requireReviewer(req: Request): void {
    if (!reviewerHash) fail(503, 'Chưa cấu hình mã người duyệt mẫu.');
    if (!isReviewer(digest(bearer(req)))) fail(403, 'Mã người duyệt không đúng.');
  }

  async function getOwned(req: Request): Promise<StoredCase> {
    const record = await db.sampleIntakeCase.findUnique({
      where: { ownerTokenHash: borrowerHash(req) },
      include: caseInclude,
    });
    return record ?? fail(404, 'Chưa có hồ sơ mẫu cho phiên này.');
  }

  async function changeCase(
    record: StoredCase,
    expectedVersion: number,
    data: Prisma.SampleIntakeCaseUpdateManyMutationInput,
    event: { actor: 'BORROWER' | 'REVIEWER'; action: SampleEventAction; note?: string },
    writeDocuments?: (tx: Prisma.TransactionClient, version: number) => Promise<void>,
  ): Promise<StoredCase> {
    const version = expectedVersion + 1;
    return db.$transaction(async (tx) => {
      const result = await tx.sampleIntakeCase.updateMany({
        where: { id: record.id, version: expectedVersion },
        data: { ...data, version },
      });
      if (result.count !== 1) fail(409, 'Hồ sơ đã thay đổi. Hãy tải lại trước khi tiếp tục.');
      await writeDocuments?.(tx, version);
      await tx.sampleIntakeEvent.create({ data: { ...event, caseId: record.id, version } });
      return tx.sampleIntakeCase.findUniqueOrThrow({
        where: { id: record.id },
        include: caseInclude,
      });
    });
  }

  function assertVersion(record: StoredCase, expected: number): void {
    if (record.version !== expected) fail(409, 'Hồ sơ đã thay đổi. Hãy tải lại trước khi tiếp tục.');
  }

  router.get('/catalog', (_req, res) => {
    res.json({ applicants, documents, reviewEnabled: reviewerHash !== null } satisfies SampleCatalog);
  });

  router.post('/case', endpoint(async (req, res) => {
    const ownerTokenHash = borrowerHash(req);
    const { applicantId } = z.object({ applicantId: z.enum(sampleApplicantIds) }).strict().parse(req.body);
    const applicant = applicants.find((item) => item.id === applicantId)!;
    const record = await db.sampleIntakeCase.upsert({
      where: { ownerTokenHash },
      update: {},
      create: {
        applicantId,
        name: applicant.name,
        segment: applicant.segment,
        ownerTokenHash,
        events: { create: { version: 1, actor: 'BORROWER', action: 'CREATED' } },
      },
      include: caseInclude,
    }).catch(async (error: unknown) => {
      // A concurrent first request may have created the same browser session.
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        const existing = await db.sampleIntakeCase.findUnique({ where: { ownerTokenHash }, include: caseInclude });
        if (existing) return existing;
      }
      throw error;
    });
    if (record.applicantId !== applicantId) fail(409, 'Phiên này đã có một hồ sơ mẫu khác.');
    res.json(serialize(record));
  }));

  router.get('/case', endpoint(async (req, res) => {
    res.json(serialize(await getOwned(req)));
  }));

  router.post('/case/documents', endpoint(async (req, res) => {
    const { expectedVersion, templateId } = versionInput.extend({
      templateId: z.enum(sampleDocumentIds),
    }).strict().parse(req.body);
    const record = await getOwned(req);
    assertVersion(record, expectedVersion);
    if (record.status !== 'DRAFT' && record.status !== 'NEEDS_INFO') {
      fail(409, 'Chỉ thêm chứng từ khi hồ sơ là bản nháp hoặc cần bổ sung.');
    }
    const template = documents.find((item) => item.id === templateId)!;
    const latest = record.documents.filter((doc) => doc.templateId === templateId).at(-1);
    if (latest && (record.supplementRequiredSince === null || latest.addedVersion > record.supplementRequiredSince)) {
      fail(409, 'Chứng từ mẫu đã được thêm trong lượt nộp này.');
    }
    const updated = await changeCase(record, expectedVersion, {}, {
      actor: 'BORROWER', action: 'DOCUMENT_ADDED', note: template.title,
    }, async (tx, version) => {
      if (latest) {
        await tx.sampleIntakeDocument.update({ where: { id: latest.id }, data: { status: 'SUPERSEDED' } });
      }
      await tx.sampleIntakeDocument.create({
        data: {
          caseId: record.id, templateId, title: template.title,
          source: template.source, period: template.period, addedVersion: version,
        },
      });
    });
    res.json(serialize(updated));
  }));

  router.post('/case/submit', endpoint(async (req, res) => {
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await getOwned(req);
    assertVersion(record, expectedVersion);
    if (record.status !== 'DRAFT' && record.status !== 'NEEDS_INFO') fail(409, 'Hồ sơ không ở trạng thái cho phép gửi duyệt.');
    if (record.documents.length === 0) fail(409, 'Hãy thêm ít nhất một chứng từ mẫu.');
    const requestedAt = record.supplementRequiredSince;
    if (requestedAt !== null && !record.documents.some((doc) => doc.addedVersion > requestedAt)) {
      fail(409, 'Hãy bổ sung chứng từ mẫu trước khi gửi lại.');
    }
    res.json(serialize(await changeCase(record, expectedVersion, {
      status: 'SUBMITTED', supplementRequiredSince: null,
    }, { actor: 'BORROWER', action: 'SUBMITTED' })));
  }));

  router.get('/review/cases', endpoint(async (req, res) => {
    requireReviewer(req);
    const records = await db.sampleIntakeCase.findMany({
      where: { status: { not: 'DRAFT' } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, segment: true, status: true, version: true, updatedAt: true },
    });
    res.json(records.map(serializeSummary));
  }));

  async function getReviewCase(req: Request): Promise<StoredCase> {
    requireReviewer(req);
    const id = z.string().uuid().parse(req.params['id']);
    const record = await db.sampleIntakeCase.findFirst({
      where: { id, status: { not: 'DRAFT' } },
      include: caseInclude,
    });
    return record ?? fail(404, 'Không tìm thấy hồ sơ đã gửi duyệt.');
  }

  router.get('/review/cases/:id', endpoint(async (req, res) => {
    res.json(serialize(await getReviewCase(req)));
  }));

  router.post('/review/cases/:id/decisions', endpoint(async (req, res) => {
    const record = await getReviewCase(req);
    const { expectedVersion, decision, note } = decisionInput.parse(req.body);
    assertVersion(record, expectedVersion);
    if (record.status !== 'SUBMITTED') fail(409, 'Hồ sơ chưa sẵn sàng để duyệt.');
    if (decision !== 'VERIFY' && !note) fail(400, 'Hãy nhập lý do để người nộp biết cần xử lý gì.');
    const nextStatus: Record<SampleDecision, SampleCaseStatus> = {
      REQUEST_INFO: 'NEEDS_INFO', VERIFY: 'VERIFIED', REJECT: 'REJECTED',
    };
    const status = nextStatus[decision];
    const updated = await changeCase(record, expectedVersion, {
      status, supplementRequiredSince: decision === 'REQUEST_INFO' ? expectedVersion + 1 : null,
    }, { actor: 'REVIEWER', action: decision, note: note || undefined }, async (tx) => {
      if (decision !== 'REQUEST_INFO') {
        await tx.sampleIntakeDocument.updateMany({
          where: { caseId: record.id, status: 'PENDING' }, data: { status },
        });
      }
    });
    res.json(serialize(updated));
  }));

  return router;
}
