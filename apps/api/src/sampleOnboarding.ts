import { createHash, timingSafeEqual } from 'node:crypto';
import { raw, Router, type Request } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { checkDocumentFile, decryptDocument, documentLimit, documentTypes, encryptDocument } from './sampleDocumentFiles.js';
import { endpoint, fail } from './sampleRouteSupport.js';
import { sampleLoanRequestsRouter } from './sampleLoanRequests.js';
import { requireAccount } from './accounts.js';
import type { TestnetLoanEscrow } from './testnetLoanEscrow.js';
import type { TestnetReputation } from './testnetReputation.js';
import { evaluatedProfile, incomeEvidenceReport, missingProfileDocuments, profileFor, profilePolicy, sampleProfilesInCatalog } from './sampleProfiles.js';
import { getRepaymentEvidence, type RepaymentEvidence } from './sampleRepaymentEvidence.js';
import { decideDefault, listDefaultReviews } from './sampleDefaultReviews.js';
import { approveReserveClaim, payReserveBatch, reserveOverview } from './sampleReserveFund.js';
import { confirmRestructure, listRestructures, proposeRestructure, restructureInput } from './sampleRestructuring.js';
import {
  sampleApplicantIds,
  sampleDocumentIds,
  type SampleCase,
  type SampleCaseStatus,
  type SampleCaseSummary,
  type SampleCatalog,
  type SampleDecision,
  type SampleEventAction,
  type PublicAccountRole,
} from '@stellar-p2p/shared';

const documents: SampleCatalog['documents'] = [
  { id: 'bank-statement', title: 'Sao kê mẫu', source: 'Ngân hàng giả lập', period: '09–11/2026' },
  { id: 'payroll', title: 'Bảng lương mẫu', source: 'Đơn vị sử dụng lao động giả lập', period: '10/2026' },
  { id: 'employment-contract', title: 'Hợp đồng lao động mẫu', source: 'Đơn vị sử dụng lao động giả lập', period: '2026' },
  { id: 'sales-invoice', title: 'Hóa đơn bán hàng mẫu', source: 'Đơn vị bán hàng giả lập', period: '10/2026' },
  { id: 'paid-order', title: 'Chứng từ thanh toán đơn hàng mẫu', source: 'Đối tác giả lập', period: '10/2026' },
  { id: 'utility-receipt', title: 'Biên lai điện nước mẫu', source: 'Đơn vị tiện ích giả lập', period: '10/2026' },
  { id: 'business-registration', title: 'Đăng ký doanh nghiệp và thông tin đại diện mẫu', source: 'Bộ hồ sơ định danh mẫu', period: '2026' },
  { id: 'business-bank-statement', title: 'Sao kê tài khoản doanh nghiệp mẫu', source: 'Ngân hàng giả lập', period: '09–11/2026' },
  { id: 'operating-expenses', title: 'Bảng giá vốn, chi phí và thuế mẫu', source: 'Sổ kế toán mô phỏng', period: '09–11/2026' },
  { id: 'supplier-payments', title: 'Công nợ và lịch thanh toán nhà cung cấp mẫu', source: 'Đối tác giả lập', period: '09–11/2026' },
];

const versionInput = z.object({ expectedVersion: z.number().int().positive().max(2_147_483_646) });
const incomeMoney = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const incomeMonths = z.array(z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  declared: incomeMoney, received: incomeMoney, costs: incomeMoney,
}).strict()).min(3).max(6).refine((rows) =>
  new Set(rows.map((row) => row.month)).size === rows.length && rows.every((row) => row.received <= row.declared),
);
const decisionInput = versionInput.extend({
  decision: z.enum(['REQUEST_INFO', 'VERIFY', 'REJECT']),
  note: z.string().trim().max(500).optional(),
  incomeMonths: incomeMonths.optional(),
}).strict();
const caseInclude = {
  documents: { include: { attachment: { select: { fileName: true, contentType: true } } }, orderBy: { addedVersion: 'asc' as const } },
  events: { orderBy: { version: 'asc' as const } },
};
type StoredCase = Prisma.SampleIntakeCaseGetPayload<{ include: typeof caseInclude }>;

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

function serialize(record: StoredCase, repayments?: RepaymentEvidence): SampleCase {
  const applicant = profileFor(record.applicantId);
  return {
    ...serializeSummary(record),
    applicantId: record.applicantId as SampleCase['applicantId'],
    requiredDocuments: record.assessmentPolicy === profilePolicy ? [...applicant?.documents ?? []] : [],
    assessment: record.status === 'VERIFIED' ? evaluatedProfile(record.applicantId, 3, record.assessmentPolicy, repayments, record.incomeEvidence)?.assessment ?? null : null,
    supplementRequiredSince: record.supplementRequiredSince,
    documents: record.documents.map(({ id, templateId, title, source, period, status, addedVersion, attachment }) => ({
      id, templateId: templateId as SampleCase['documents'][number]['templateId'],
      title, source, period, status: status as SampleCase['documents'][number]['status'], addedVersion,
      ...(attachment ? { attachment } : {}),
    })),
    history: record.events.map(({ version, actor, action, note, createdAt }) => ({
      version, actor: actor as SampleCase['history'][number]['actor'],
      action: action as SampleEventAction, note, createdAt: createdAt.toISOString(),
    })),
  };
}

export function sampleOnboardingRouter(
  db: PrismaClient, now?: () => Date, legacyReviewerToken?: string, escrow?: TestnetLoanEscrow, documentKey?: Buffer,
  reputation?: TestnetReputation,
): Router {
  const router = Router();
  async function currentRepayments(record: StoredCase) {
    if (!record.accountId || record.status !== 'VERIFIED') return undefined;
    await escrow?.reconcileFor(record.id);
    return getRepaymentEvidence(db, record.id, now?.() ?? new Date());
  }
  const reviewerHash = legacyReviewerToken ? digest(legacyReviewerToken) : null;
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  function isReviewer(hash: Buffer): boolean {
    return reviewerHash !== null && timingSafeEqual(hash, reviewerHash);
  }

  async function borrowerIdentity(req: Request, requireWallet = false) {
    if (!reviewerHash) {
      const account = await requireAccount(db, req, 'BORROWER');
      if (requireWallet && !account.walletAddress) return fail(403, 'Hãy kết nối ví Stellar Testnet trước.');
      return { accountId: account.id, ownerTokenHash: digest('account:' + account.id).toString('hex') };
    }
    const hash = digest(bearer(req));
    if (isReviewer(hash)) fail(403, 'Dùng phiên người nộp để thao tác với hồ sơ.');
    return { accountId: null, ownerTokenHash: hash.toString('hex') };
  }

  async function requireReviewer(req: Request) {
    if (reviewerHash) {
      if (!isReviewer(digest(bearer(req)))) fail(403, 'Mã người duyệt không đúng.');
    } else {
      await requireAccount(db, req, 'REVIEWER');
    }
  }

  async function getOwned(req: Request, requireWallet = false): Promise<StoredCase> {
    const { ownerTokenHash } = await borrowerIdentity(req, requireWallet);
    const record = await db.sampleIntakeCase.findUnique({
      where: { ownerTokenHash },
      include: caseInclude,
    });
    return record ?? fail(404, 'Chưa có hồ sơ mẫu cho phiên này.');
  }

  async function getLoanActor(req: Request, intent?: PublicAccountRole, requireWallet = false) {
    if (reviewerHash) return { ...await getOwned(req), walletAddress: null };
    const account = await requireAccount(db, req, ...(intent ? [intent] : ['BORROWER', 'LENDER'] as const));
    const loanRole = account.role as PublicAccountRole;
    if (loanRole === 'BORROWER') {
      if (requireWallet && !account.walletAddress) {
        return fail(403, 'Hãy kết nối ví Stellar Testnet trước.');
      }
      const record = await db.sampleIntakeCase.findUnique({ where: { accountId: account.id } });
      if (!record) return fail(403, 'Cần hồ sơ mẫu đã xác minh.');
      return { ...record, loanRole, walletAddress: account.walletAddress };
    }
    // The lending engine keeps a case foreign key for reservation and funding ownership.
    const record = await db.sampleIntakeCase.upsert({
      where: { accountId: account.id },
      update: {},
      create: {
        accountId: account.id,
        ownerTokenHash: digest('account:' + account.id).toString('hex'),
        applicantId: 'lender:' + account.id,
        name: account.username,
        segment: 'Người cho vay',
        status: 'LENDER_ACCOUNT',
      },
    });
    return { ...record, loanRole, walletAddress: account.walletAddress };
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

  router.use('/loan-requests', sampleLoanRequestsRouter(db, getLoanActor, now, escrow, reputation));

  router.get('/case/reputation', endpoint(async (req, res) => {
    const record = await getOwned(req);
    if (!reputation) {
      res.json(null);
      return;
    }
    res.json(await reputation.status(record.id, now?.() ?? new Date()));
  }));

  router.post('/case/reputation/sync', endpoint(async (req, res) => {
    if (!reputation) return fail(503, 'Chưa cấu hình chứng thực tín nhiệm Testnet.');
    const record = await getOwned(req, true);
    await escrow?.reconcileFor(record.id);
    const at = now?.() ?? new Date();
    await reputation.sync(record.id, at);
    res.json(await reputation.status(record.id, at));
  }));

  router.get('/catalog', (_req, res) => {
    res.json({ applicants: sampleProfilesInCatalog, documents, reviewEnabled: true } satisfies SampleCatalog);
  });

  router.post('/case', endpoint(async (req, res) => {
    const { ownerTokenHash, accountId } = await borrowerIdentity(req, true);
    const { applicantId, consent } = z.object({
      applicantId: z.enum(sampleApplicantIds), consent: z.literal(true).optional(),
    }).strict().parse(req.body);
    if (accountId && !consent) return fail(400, 'Cần xác nhận đồng ý xử lý dữ liệu mẫu.');
    if (accountId && applicantId === 'independent-worker') return fail(400, 'Hãy chọn một trong ba nhóm hồ sơ hiện tại.');
    const applicant = profileFor(applicantId)!;
    const record = await db.sampleIntakeCase.upsert({
      where: { ownerTokenHash },
      update: {},
      create: {
        applicantId,
        assessmentPolicy: accountId ? profilePolicy : null,
        name: applicant.name,
        segment: applicant.segment,
        ownerTokenHash,
        accountId,
        events: { create: {
          version: 1, actor: 'BORROWER', action: 'CREATED',
          note: accountId ? 'Đã đồng ý xử lý hồ sơ mẫu.' : undefined,
        } },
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
    const record = await getOwned(req);
    res.json(serialize(record, await currentRepayments(record)));
  }));

  async function addDocument(
    req: Request, expectedVersion: number, templateId: SampleCase['documents'][number]['templateId'],
    customTitle?: string, attachment?: { fileName: string; contentType: string; encrypted: Uint8Array<ArrayBuffer> },
  ) {
    const record = await getOwned(req, true);
    assertVersion(record, expectedVersion);
    if (record.status !== 'DRAFT' && record.status !== 'NEEDS_INFO') {
      fail(409, 'Chỉ thêm chứng từ khi hồ sơ là bản nháp hoặc cần bổ sung.');
    }
    if (attachment && record.documents.filter((doc) => doc.attachment).length >= 20) {
      fail(409, 'Mỗi hồ sơ được lưu tối đa 20 tệp.');
    }
    const template = documents.find((item) => item.id === templateId);
    if (templateId !== 'other' && record.assessmentPolicy === profilePolicy &&
        !profileFor(record.applicantId)?.documents.some((id) => id === templateId)) {
      fail(400, 'Chứng từ này không thuộc nhóm hồ sơ đã chọn.');
    }
    const latest = templateId === 'other' ? undefined : record.documents.filter((doc) => doc.templateId === templateId).at(-1);
    if (latest && !attachment && (record.supplementRequiredSince === null || latest.addedVersion > record.supplementRequiredSince)) {
      fail(409, 'Chứng từ mẫu đã được thêm trong lượt nộp này.');
    }
    const title = (attachment ? template?.title.replace(/ mẫu$/, '') : template?.title) ?? customTitle ?? 'Chứng từ khác';
    return changeCase(record, expectedVersion, {}, {
      actor: 'BORROWER', action: 'DOCUMENT_ADDED', note: title,
    }, async (tx, version) => {
      if (latest) {
        await tx.sampleIntakeDocument.update({ where: { id: latest.id }, data: { status: 'SUPERSEDED' } });
      }
      await tx.sampleIntakeDocument.create({
        data: {
          caseId: record.id, templateId, title, addedVersion: version,
          source: attachment ? 'Tệp do người vay tải lên' : template!.source,
          period: attachment ? 'Theo nội dung tệp' : template!.period,
          ...(attachment ? { attachment: { create: attachment } } : {}),
        },
      });
    });
  }

  router.post('/case/documents', endpoint(async (req, res) => {
    const { expectedVersion, templateId } = versionInput.extend({
      templateId: z.enum(sampleDocumentIds),
    }).strict().parse(req.body);
    res.json(serialize(await addDocument(req, expectedVersion, templateId)));
  }));

  router.post('/case/document-files', raw({ type: documentTypes, limit: documentLimit, inflate: false }), endpoint(async (req, res) => {
    if (!documentKey) return fail(503, 'Tính năng tải tệp chưa được cấu hình.');
    const fields = z.object({
      expectedVersion: z.coerce.number().int().positive().max(2_147_483_646),
      templateId: z.enum([...sampleDocumentIds, 'other']),
      title: z.string().trim().min(1).max(100).optional(),
      fileName: z.string().trim().min(1).max(140).regex(/^[^\u0000-\u001f\u007f/\\]+$/),
    }).strict().parse(req.query);
    if (fields.templateId === 'other' && !fields.title) fail(400, 'Nhập tên chứng từ khác.');
    const contentType = req.is(documentTypes) || '';
    const body = checkDocumentFile(req.body, contentType);
    const attachment = { fileName: fields.fileName, contentType, encrypted: encryptDocument(body, documentKey) };
    res.status(201).json(serialize(await addDocument(req, fields.expectedVersion, fields.templateId, fields.title, attachment)));
  }));

  const serveDocumentFile = (loadCase: (req: Request) => Promise<StoredCase>) => endpoint(async (req, res) => {
    if (!documentKey) return fail(503, 'Tính năng xem tệp chưa được cấu hình.');
    const record = await loadCase(req);
    const id = z.string().uuid().parse(req.params['documentId']);
    if (!record.documents.some((doc) => doc.id === id && doc.attachment)) fail(404, 'Không tìm thấy tệp chứng từ.');
    const file = await db.sampleDocumentAttachment.findUnique({ where: { documentId: id } });
    if (!file) return fail(404, 'Không tìm thấy tệp chứng từ.');
    res.set('X-Content-Type-Options', 'nosniff');
    res.attachment(file.fileName).type(file.contentType).send(decryptDocument(file.encrypted, documentKey));
  });

  router.get('/case/document-files/:documentId', serveDocumentFile(getOwned));

  router.post('/case/submit', endpoint(async (req, res) => {
    const { expectedVersion } = versionInput.strict().parse(req.body);
    const record = await getOwned(req, true);
    assertVersion(record, expectedVersion);
    if (record.status !== 'DRAFT' && record.status !== 'NEEDS_INFO') fail(409, 'Hồ sơ không ở trạng thái cho phép gửi duyệt.');
    if (record.documents.length === 0) fail(409, 'Hãy thêm ít nhất một chứng từ.');
    const requestedAt = record.supplementRequiredSince;
    if (requestedAt !== null && !record.documents.some((doc) => doc.addedVersion > requestedAt)) {
      fail(409, 'Hãy bổ sung chứng từ trước khi gửi lại.');
    }
    res.json(serialize(await changeCase(record, expectedVersion, {
      status: 'SUBMITTED', supplementRequiredSince: null,
    }, { actor: 'BORROWER', action: 'SUBMITTED' })));
  }));

  const reviewableCases: Prisma.SampleIntakeCaseWhereInput = {
    status: { notIn: ['DRAFT', 'LENDER_ACCOUNT'] },
    accountId: reviewerHash ? null : { not: null },
  };

  router.get('/review/cases', endpoint(async (req, res) => {
    await requireReviewer(req);
    const records = await db.sampleIntakeCase.findMany({
      where: reviewableCases,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, name: true, segment: true, status: true, version: true, updatedAt: true,
        account: { select: { username: true } },
      },
    });
    res.json(records.map((record) => ({ ...serializeSummary(record), submittedBy: record.account?.username })));
  }));

  router.get('/review/defaults', endpoint(async (req, res) => {
    if (reviewerHash) await requireReviewer(req);
    else await requireAccount(db, req, 'REVIEWER', 'RISK_MANAGER');
    res.json(reviewerHash ? [] : await listDefaultReviews(db, now ?? (() => new Date()), escrow));
  }));

  const defaultDecision = z.discriminatedUnion('action', [
    versionInput.extend({ action: z.literal('REVIEW'), note: z.string().trim().min(1).max(500) }).strict(),
    versionInput.extend({
      action: z.literal('CONFIRM'), note: z.string().trim().min(1).max(500), reviewedAt: z.string().datetime(),
    }).strict(),
  ]);
  router.post('/review/defaults/:id/decisions', endpoint(async (req, res) => {
    if (reviewerHash) return fail(403, 'Cần tài khoản nhân viên được cấp quyền để xử lý khoản vay Testnet.');
    const input = defaultDecision.parse(req.body);
    const account = await requireAccount(db, req, input.action === 'REVIEW' ? 'REVIEWER' : 'RISK_MANAGER');
    const requestId = z.string().uuid().parse(req.params['id']);
    res.json(await decideDefault(db, now ?? (() => new Date()), escrow, requestId, account.id, input));
  }));

  const reserveClock = now ?? (() => new Date());
  router.get('/review/reserve', endpoint(async (req, res) => {
    await requireAccount(db, req, 'RISK_MANAGER');
    res.json(await reserveOverview(db, reserveClock()));
  }));
  router.post('/review/reserve/claims/:id/approve', endpoint(async (req, res) => {
    const account = await requireAccount(db, req, 'RISK_MANAGER');
    await approveReserveClaim(db, reserveClock, escrow, z.string().uuid().parse(req.params['id']), account.id);
    res.json(await reserveOverview(db, reserveClock()));
  }));
  router.post('/review/reserve/batches/:month/pay', endpoint(async (req, res) => {
    const account = await requireAccount(db, req, 'RISK_MANAGER');
    const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(req.params['month']);
    await payReserveBatch(db, reserveClock, escrow, month, account.id);
    res.json(await reserveOverview(db, reserveClock()));
  }));

  const restructureRoles = ['BORROWER', 'LENDER', 'RISK_MANAGER'] as const;
  router.get('/restructures', endpoint(async (req, res) => {
    const { id, role } = await requireAccount(db, req, ...restructureRoles);
    res.json(await listRestructures(db, { id, role: role as typeof restructureRoles[number] }, reserveClock()));
  }));
  router.post('/restructures/:id/propose', endpoint(async (req, res) => {
    const { id } = await requireAccount(db, req, 'BORROWER');
    res.json(await proposeRestructure(db, { id, role: 'BORROWER' }, z.string().uuid().parse(req.params['id']),
      restructureInput.parse(req.body), reserveClock()));
  }));
  router.post('/restructures/:id/confirm', endpoint(async (req, res) => {
    const { id, role } = await requireAccount(db, req, ...restructureRoles);
    res.json(await confirmRestructure(db, { id, role: role as typeof restructureRoles[number] },
      z.string().uuid().parse(req.params['id']), reserveClock()));
  }));

  async function getReviewCase(req: Request): Promise<StoredCase> {
    await requireReviewer(req);
    const id = z.string().uuid().parse(req.params['id']);
    const record = await db.sampleIntakeCase.findFirst({
      where: { id, ...reviewableCases },
      include: caseInclude,
    });
    return record ?? fail(404, 'Không tìm thấy hồ sơ đã gửi duyệt.');
  }

  router.get('/review/cases/:id', endpoint(async (req, res) => {
    const record = await getReviewCase(req);
    res.json(serialize(record, await currentRepayments(record)));
  }));

  router.get('/review/cases/:id/document-files/:documentId', serveDocumentFile(getReviewCase));

  router.post('/review/cases/:id/decisions', endpoint(async (req, res) => {
    const record = await getReviewCase(req);
    const { expectedVersion, decision, note, incomeMonths: reviewedIncome } = decisionInput.parse(req.body);
    assertVersion(record, expectedVersion);
    if (record.status !== 'SUBMITTED') fail(409, 'Hồ sơ chưa sẵn sàng để duyệt.');
    if (decision !== 'VERIFY' && !note) fail(400, 'Hãy nhập lý do để người nộp biết cần xử lý gì.');
    if (reviewedIncome && (decision !== 'VERIFY' || record.assessmentPolicy !== profilePolicy)) {
      return fail(400, 'Chỉ nhập số liệu nguồn thu khi xác minh hồ sơ mẫu hiện tại.');
    }
    if (decision === 'VERIFY' && record.assessmentPolicy === profilePolicy) {
      const present = record.documents.filter((doc) => doc.status === 'PENDING' || doc.status === 'VERIFIED');
      const missing = missingProfileDocuments(record.applicantId, present.map((doc) => doc.templateId as SampleCase['requiredDocuments'][number]));
      if (!reviewedIncome && present.some((doc) =>
        doc.attachment && profileFor(record.applicantId)?.documents.some((id) => id === doc.templateId))) {
        fail(409, 'Hãy nhập số liệu đã đối chiếu từ các chứng từ bắt buộc được tải lên.');
      }
      if (missing.length) {
        const titles = documents.filter((doc) => missing.includes(doc.id)).map((doc) => doc.title);
        return fail(409, 'Hãy yêu cầu bổ sung các chứng từ còn thiếu. ' + titles.join(', '));
      }
    }
    let incomeEvidence = record.incomeEvidence;
    if (reviewedIncome) {
      const assessedOn = new Date((now?.() ?? new Date()).getTime() + 7 * 60 * 60 * 1_000).toISOString().slice(0, 10);
      const isBusiness = record.applicantId === 'small-business' || record.applicantId === 'new-enterprise';
      const report = incomeEvidenceReport(reviewedIncome, assessedOn, isBusiness);
      if (!report || report.rows.length !== reviewedIncome.length) {
        return fail(409, 'Cần đủ 3–6 tháng liên tiếp gần nhất đã kết thúc.');
      }
      if (report.ratioBps === null || report.ratioBps < 8_000) {
        return fail(409, 'Nguồn thu xác minh chưa đủ 80%. Hãy yêu cầu bổ sung hồ sơ.');
      }
      incomeEvidence = JSON.stringify({ assessedOn, rows: reviewedIncome });
    }
    const nextStatus: Record<SampleDecision, SampleCaseStatus> = {
      REQUEST_INFO: 'NEEDS_INFO', VERIFY: 'VERIFIED', REJECT: 'REJECTED',
    };
    const status = nextStatus[decision];
    const updated = await changeCase(record, expectedVersion, {
      status, incomeEvidence, supplementRequiredSince: decision === 'REQUEST_INFO' ? expectedVersion + 1 : null,
    }, { actor: 'REVIEWER', action: decision, note: note || undefined }, async (tx) => {
      if (decision !== 'REQUEST_INFO') {
        await tx.sampleIntakeDocument.updateMany({
          where: { caseId: record.id, status: 'PENDING' }, data: { status },
        });
      }
    });
    res.json(serialize(updated));
    if (decision === 'VERIFY') {
      void reputation?.sync(updated.id, now?.() ?? new Date()).catch(() => {
        // The verified case stays saved. The borrower can retry publication.
        console.warn('[Reputation] Chưa thể xuất bản hồ sơ vừa xác minh.');
      });
    }
  }));

  return router;
}
