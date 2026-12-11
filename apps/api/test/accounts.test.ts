import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { Keypair } from '@stellar/stellar-sdk';
import express from 'express';
import { createReviewer } from '../src/accounts.js';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';
import { decideDefault, type DefaultReviewLedger } from '../src/sampleDefaultReviews.js';
import { allocateReserve, approveReserveClaim, payReserveBatch } from '../src/sampleReserveFund.js';
import { sampleOnboardingRouter } from '../src/sampleOnboarding.js';
import { TestnetLoanEscrow } from '../src/testnetLoanEscrow.js';

test('allocates the Fintech shortage example and resolves equal remainders by loan code', () => {
  assert.deepEqual(allocateReserve([
    { requestId: 'A', principal: 3_000_000 }, { requestId: 'B', principal: 2_000_000 }, { requestId: 'C', principal: 5_000_000 },
  ], 1_000_000), new Map([['A', 300_000], ['B', 200_000], ['C', 500_000]]));
  const tied = [{ requestId: 'B', principal: 10_000 }, { requestId: 'A', principal: 10_000 }];
  assert.deepEqual(allocateReserve(tied, 1), new Map([['A', 1], ['B', 0]]));
  assert.deepEqual(allocateReserve(tied, 0), new Map([['A', 0], ['B', 0]]));
});

test('registers, logs in and enforces three account roles through a sample funding and refund', async (t) => {
  const storage = fileURLToPath(new URL('../../../storage/', import.meta.url));
  await mkdir(storage, { recursive: true });
  const dir = await mkdtemp(join(storage, 'stellar-accounts-'));
  const filename = join(dir, 'accounts.db');
  await writeFile(filename, '');
  const db = new PrismaClient({ datasourceUrl: 'file:' + filename.replaceAll('\\', '/') });
  t.after(async () => { await db.$disconnect(); await rm(dir, { recursive: true, force: true }); });
  for (const name of ['001_sample_intake.sql', '002_sample_loan_requests.sql', '003_sample_loan_funding.sql', '004_accounts.sql', '005_wallet_and_demo_profiles.sql', '006_testnet_escrow.sql', '007_testnet_installments.sql', '008_default_decisions.sql', '009_reserve_fund.sql', '010_monthly_income_and_limits.sql', '011_funded_limit_recheck.sql', '012_reservation_attempts.sql', '013_prepayment_simulation.sql', '014_restructure_proposals.sql', '015_sample_document_attachments.sql']) {
    const sql = await readFile(new URL('../../../database/migrations/' + name, import.meta.url), 'utf8');
    for (const statement of sql.split(';').map((entry) => entry.trim()).filter(Boolean)) {
      await db.$executeRawUnsafe(statement);
    }
  }
  let scoringTime: Date | undefined;
  const server = createApp({
    config: parseConfig({ SAMPLE_DOCUMENT_KEY: randomBytes(32).toString('hex') }), sampleDb: db,
    sampleLoanClock: () => scoringTime ?? new Date(),
    checkDb: async () => ({ ok: true }), checkRpc: async () => ({ ok: true }),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1';
  async function call(path: string, status: number, cookie?: string, body?: object, extraHeaders?: Record<string, string>, target = base) {
    const response = await fetch(target + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return { data, cookie: response.headers.get('set-cookie')?.split(';')[0], headers: response.headers };
  }
  const password = 'sample-test-password';
  const auth = '/auth';
  const sample = '/sample-onboarding';
  const loans = sample + '/loan-requests';
  await call(auth + '/register', 400, undefined, { username: 'fake-reviewer', password, role: 'REVIEWER' });
  await call(auth + '/register', 400, undefined, { username: 'fake-risk-manager', password, role: 'RISK_MANAGER' });
  await call(auth + '/register', 403, undefined, { username: 'other', password, role: 'LENDER' }, { Origin: 'https://untrusted.example' });
  await call(sample + '/case', 401, undefined, { applicantId: 'salary-worker' }, { Authorization: 'Bearer ' + randomBytes(32).toString('hex') });
  const register = await call(auth + '/register', 201, undefined, { username: 'Nguoi.Vay', password, role: 'BORROWER' });
  assert.equal(register.data.username, 'nguoi.vay');
  assert.match(register.headers.get('set-cookie') ?? '', /HttpOnly; SameSite=Strict/i);
  const stored = await db.account.findUniqueOrThrow({ where: { username: 'nguoi.vay' } });
  assert.notEqual(stored.passwordHash, password);
  assert(!('passwordHash' in register.data));
  await call(auth + '/register', 409, undefined, { username: 'nguoi.vay', password, role: 'LENDER' });
  await call(auth + '/login', 401, undefined, { username: 'nguoi.vay', password: 'wrong' });
  const lender = (await call(auth + '/register', 201, undefined, { username: 'nguoi-cho-vay', password, role: 'LENDER' })).cookie;
  const staff = await createReviewer(db, 'nguoi-duyet', password);
  const reviewer = (await call(auth + '/login', 200, undefined, { username: 'nguoi-duyet', password })).cookie;
  const manager = await createReviewer(db, 'quan-ly-rui-ro', password, 'RISK_MANAGER');
  const managerLogin = await call(auth + '/login', 200, undefined, { username: manager.username, password });
  assert.equal(managerLogin.data.role, 'RISK_MANAGER');
  await call(sample + '/review/cases', 403, managerLogin.cookie);
  const borrower = register.cookie;
  await call(sample + '/review/cases', 403, borrower);
  await call(sample + '/case', 403, lender);
  await call(loans, 403, reviewer);
  await call(loans, 403, borrower);
  const catalog = (await call(sample + '/catalog', 200)).data;
  assert.deepEqual(catalog.applicants.map((item: { id: string }) => item.id), ['salary-worker', 'small-business', 'new-enterprise']);
  const enterprise = catalog.applicants[2];
  await call(sample + '/case', 403, borrower, { applicantId: enterprise.id, consent: true });
  await call('/wallet/challenge', 403, reviewer, { address: Keypair.random().publicKey() });
  const wallet = Keypair.random();
  const { data: challenge } = await call('/wallet/challenge', 200, borrower, { address: wallet.publicKey() });
  const hash = createHash('sha256').update('Stellar Signed Message:\n').update(challenge.message).digest();
  const wrongSignature = Keypair.random().sign(hash).toString('base64');
  await call('/wallet/verify', 400, borrower, { nonce: challenge.nonce, signature: wrongSignature });
  const signature = wallet.sign(hash).toString('base64');
  await call('/wallet/verify', 409, lender, { nonce: challenge.nonce, signature });
  await call('/wallet/verify', 200, borrower, { nonce: challenge.nonce, signature });
  await call('/wallet/verify', 409, borrower, { nonce: challenge.nonce, signature });
  assert.equal((await call(auth + '/me', 200, borrower)).data.walletAddress, wallet.publicKey());
  await call(sample + '/case', 400, borrower, { applicantId: enterprise.id });
  let { data: record } = await call(sample + '/case', 200, borrower, { applicantId: enterprise.id, consent: true });
  assert.equal(record.assessment, null);
  assert.equal(record.requiredDocuments.length, 5);
  await call(sample + '/case/documents', 400, borrower, { templateId: 'payroll', expectedVersion: record.version });
  async function attach(templateId: string) {
    ({ data: record } = await call(sample + '/case/documents', 200, borrower, { templateId, expectedVersion: record.version }));
  }
  async function submit() {
    ({ data: record } = await call(sample + '/case/submit', 200, borrower, { expectedVersion: record.version }));
  }
  await attach(enterprise.documents[0]);
  const fileQuery = new URLSearchParams({
    expectedVersion: String(record.version), templateId: 'other', title: 'Chứng từ bổ sung', fileName: 'demo.pdf',
  });
  const fileUrl = base + sample + '/case/document-files?' + fileQuery;
  const file = '%PDF-1.4\n%%EOF\n';
  const upload = (content: string) => fetch(fileUrl, {
    method: 'POST', headers: { Cookie: borrower!, 'Content-Type': 'application/pdf' }, body: content,
  });
  assert.equal((await upload('plain text')).status, 415);
  const uploaded = await upload(file);
  assert.equal(uploaded.status, 201);
  record = await uploaded.json();
  const attachment = record.documents.at(-1);
  assert.equal(attachment.templateId, 'other');
  assert.equal(attachment.attachment.fileName, 'demo.pdf');
  const storedFile = await db.sampleDocumentAttachment.findUniqueOrThrow({ where: { documentId: attachment.id } });
  assert.notDeepEqual(Buffer.from(storedFile.encrypted), Buffer.from(file));
  const borrowerFile = base + sample + '/case/document-files/' + attachment.id;
  const reviewerFile = base + sample + '/review/cases/' + record.id + '/document-files/' + attachment.id;
  const download = (url: string, cookie: string | undefined) => fetch(url, { headers: { Cookie: cookie ?? '' } });
  assert.equal((await download(borrowerFile, lender)).status, 403);
  assert.equal((await download(reviewerFile, reviewer)).status, 404);
  assert.equal(await (await download(borrowerFile, borrower)).text(), file);
  await submit();
  const downloaded = await download(reviewerFile, reviewer);
  assert.equal(downloaded.status, 200);
  assert.match(downloaded.headers.get('content-disposition') ?? '', /^attachment/);
  assert.equal(await downloaded.text(), file);
  const decisions = sample + '/review/cases/' + record.id + '/decisions';
  await call(decisions, 403, lender, { decision: 'VERIFY', expectedVersion: record.version });
  await call(decisions, 409, reviewer, { decision: 'VERIFY', expectedVersion: record.version });
  ({ data: record } = await call(decisions, 200, reviewer, { decision: 'REQUEST_INFO', expectedVersion: record.version, note: 'Cần thêm sao kê và chứng từ kinh doanh.' }));
  for (const document of enterprise.documents.slice(1)) await attach(document);
  await submit();
  ({ data: record } = await call(decisions, 200, reviewer, { decision: 'VERIFY', expectedVersion: record.version }));
  assert.equal(record.assessment.score, 87);
  assert.equal(record.assessment.grade, 'A');
  assert.equal(record.assessment.months[0].received, 42_000_000);
  await call(auth + '/logout', 200, borrower, {});
  await call(auth + '/me', 401, borrower);
  const login = await call(auth + '/login', 200, undefined, { username: 'NGUOI.VAY', password });
  assert.equal((await call(sample + '/case', 200, login.cookie)).data.id, record.id);
  const draft = { principal: 3_000_000, termMonths: 3, purpose: 'BUSINESS_EXPENSES', clientRequestId: randomUUID() };
  await call(loans, 403, lender, draft);
  const { data: preview } = await call(loans + '/quote', 200, login.cookie, { principal: draft.principal, termMonths: draft.termMonths });
  assert.equal(preview.reason, null);
  assert.equal(preview.estimatedLimit, 7_940_000);
  const { data: sixMonths } = await call(loans + '/quote', 200, login.cookie, { principal: draft.principal, termMonths: 6 });
  assert.equal(sixMonths.estimatedLimit, 10_000_000);
  const limits = (await call(loans, 200, login.cookie)).data.savedLimits;
  assert.deepEqual(limits, [preview.savedLimit, sixMonths.savedLimit]);
  assert.deepEqual((await call(loans, 200, lender)).data.savedLimits, []);
  assert.equal(preview.remainingCash, 8_000_000);
  assert.equal(preview.totalRepayable, 3_060_199);
  assert.equal(preview.installments.length, 3);
  await call(loans, 409, login.cookie, { ...draft, principal: 10_000_000 });

  const { data: loan } = await call(loans, 200, login.cookie, draft);
  const request = loans + '/' + loan.id;
  const { data: published } = await call(request + '/publish', 200, login.cookie, { expectedVersion: loan.version, confirmTerms: true });
  assert.equal((await call(loans, 200, login.cookie)).data.marketplace.length, 0);
  const listing = (await call(loans, 200, lender)).data.marketplace[0];
  assert.equal(listing.id, loan.id);
  assert.deepEqual(listing.assessment, { score: 87, grade: 'A' });
  assert(!('documents' in listing));
  await call(request + '/reserve', 403, login.cookie, { expectedVersion: published.version });
  const { data: reserved } = await call(request + '/reserve', 200, lender, { expectedVersion: published.version });
  const terms = { expectedVersion: reserved.version, principal: loan.principal, confirmTerms: true };
  await call(request + '/fund', 403, login.cookie, terms);
  const { data: funded } = await call(request + '/fund', 200, lender, terms);
  assert.equal((await call(loans, 200, lender)).data.availableSampleFunds, 7_000_000);
  const { data: pending } = await call(request + '/cancel', 200, login.cookie, { expectedVersion: funded.version });
  await call(request + '/refund', 403, login.cookie, { expectedVersion: pending.version });
  const { data: refunded } = await call(request + '/refund', 200, lender, { expectedVersion: pending.version });
  assert.equal(refunded.status, 'REFUNDED');
  assert.equal((await call(loans, 200, lender)).data.availableSampleFunds, 10_000_000);

  // Seed the outcome of ledger reconciliation. Due dates fall on the 7th in Vietnam.
  const lenderCase = await db.sampleIntakeCase.findFirstOrThrow({ where: { account: { username: 'nguoi-cho-vay' } } });
  const activeLoan = await db.sampleLoanRequest.create({ data: {
    ...draft, clientRequestId: randomUUID(), borrowerCaseId: record.id,
    settlementMode: 'TESTNET', status: 'DISBURSED', annualRateBps: 1_200,
    escrow: { create: {
      contractId: 'test-escrow', loanKey: randomUUID(), offerHash: 'test-offer',
      lenderCaseId: lenderCase.id, lenderAddress: 'test-lender', borrowerAddress: 'test-borrower',
      disbursedAt: new Date('2026-08-06T17:00:00Z'),
      installments: { create: [
        { number: 1, principal: 990_066, interest: 30_000, paidAt: new Date('2026-09-07T16:59:59Z') },
        { number: 2, principal: 999_967, interest: 20_099 },
        { number: 3, principal: 1_009_967, interest: 10_100 },
      ] },
    } },
  } });
  const prepays = loans + '/' + activeLoan.id + '/prepayments';
  await call(prepays, 403, lender);
  const originalSchedule = (await call(prepays, 200, login.cookie)).data[0];
  const paymentInput = { expectedVersion: 0, clientRequestId: randomUUID(), date: '2026-09-22', amount: 500_000 };
  const versions = (await call(prepays, 200, login.cookie, paymentInput)).data;
  assert.equal(versions.length, 2);
  assert.deepEqual(versions[0], originalSchedule);
  assert.equal(versions[1].payment.allocation.accruedInterest, 9_912);
  assert.equal(versions[1].payment.allocation.prepaidPrincipal, 490_088);
  assert.deepEqual((await call(prepays, 200, login.cookie, paymentInput)).data, versions);
  await call(prepays, 409, login.cookie, { ...paymentInput, clientRequestId: randomUUID() });
  assert.deepEqual((await call(prepays, 200, login.cookie)).data, versions);
  assert.equal((await db.testnetInstallment.findUniqueOrThrow({
    where: { requestId_number: { requestId: activeLoan.id, number: 2 } },
  })).principal, 999_967);

  scoringTime = new Date('2026-10-08T00:00:00Z');
  const restructuring = sample + '/restructures';
  const propose = restructuring + '/' + activeLoan.id + '/propose';
  await call(restructuring, 403, reviewer);
  const originalLoan = (await call(restructuring, 200, login.cookie)).data.find((row: { id: string }) => row.id === activeLoan.id);
  assert.equal(originalLoan.overdueDays, 1);
  const deferred = [
    { dueDate: '2026-12-07', principal: 999_967, interest: 20_099 },
    { dueDate: '2027-01-07', principal: 1_009_967, interest: 10_100 },
  ];
  const proposalInput = { clientRequestId: randomUUID(), kind: 'DEFER', note: 'Cần thêm thời gian thu tiền đơn hàng.', installments: deferred };
  await call(propose, 403, lender, proposalInput);
  await call(propose, 400, login.cookie, { ...proposalInput, installments: [{ ...deferred[0], interest: 0 }, deferred[1]] });
  const { data: proposal } = await call(propose, 200, login.cookie, proposalInput);
  assert.equal(proposal.status, 'PENDING');
  assert.equal(proposal.borrowerConfirmedAt, null);
  assert.deepEqual(proposal.previousSchedule, originalLoan.currentSchedule);
  assert.deepEqual((await call(propose, 200, login.cookie, proposalInput)).data, proposal);
  await call(propose, 409, login.cookie, { ...proposalInput, clientRequestId: randomUUID() });

  const outsider = await call(auth + '/register', 201, undefined, { username: 'lender-outsider', password, role: 'LENDER' });
  const confirmation = restructuring + '/' + proposal.id + '/confirm';
  await call(confirmation, 404, outsider.cookie, {});
  await call(confirmation, 403, reviewer, {});
  const lenderConfirmed = (await call(confirmation, 200, lender, {})).data;
  assert(lenderConfirmed.lenderConfirmedAt);
  const managerConfirmed = (await call(confirmation, 200, managerLogin.cookie, {})).data;
  assert(managerConfirmed.managerConfirmedAt);
  assert.equal(managerConfirmed.status, 'PENDING');
  const beforeApplies = (await call(restructuring, 200, login.cookie)).data.find((row: { id: string }) => row.id === activeLoan.id);
  assert.deepEqual(beforeApplies.currentSchedule, originalLoan.currentSchedule);
  assert.equal(beforeApplies.overdueDays, 1);
  const applied = (await call(confirmation, 200, login.cookie, {})).data;
  assert.equal(applied.status, 'APPLIED_SIMULATED');
  assert.equal(applied.historyAtApplication[1].overdueDays, 1);
  assert.deepEqual((await call(confirmation, 200, lender, {})).data, applied);
  const restructured = (await call(restructuring, 200, lender)).data.find((row: { id: string }) => row.id === activeLoan.id);
  assert.deepEqual(restructured.currentSchedule, deferred);
  assert.equal(restructured.overdueDays, 0);
  assert.equal(restructured.originalHistory[1].dueDate, '2026-10-07');
  const another = (await call(propose, 200, login.cookie, {
    clientRequestId: randomUUID(), kind: 'EXTEND', note: 'Chia dư nợ thành ba kỳ.',
    installments: [
      { dueDate: '2026-12-07', principal: 669_978, interest: 10_067 },
      { dueDate: '2027-01-07', principal: 669_978, interest: 10_066 },
      { dueDate: '2027-02-07', principal: 669_978, interest: 10_066 },
    ],
  })).data;
  assert.equal(another.status, 'PENDING');
  const assessmentAt = async (time: string) => {
    scoringTime = new Date(time);
    return (await call(sample + '/case', 200, login.cookie)).data.assessment;
  };
  const due = await assessmentAt('2026-10-07T16:59:59Z');
  assert.equal(due.score, 95);
  assert.deepEqual(due.repaymentHistory, { onTime: 1, due: 1, overdueDays: 0 });
  const overdue = await assessmentAt('2026-10-07T17:00:00Z');
  assert.equal(overdue.score, 82);
  assert.deepEqual(overdue.repaymentHistory, { onTime: 1, due: 2, overdueDays: 1 });
  const overdueOverview = (await call(loans, 200, login.cookie)).data;
  assert.equal(overdueOverview.canPublish, false);
  assert.deepEqual(overdueOverview.assessment, overdue);
  const blockedQuote = await call(loans + '/quote', 409, login.cookie, { principal: draft.principal, termMonths: draft.termMonths });
  assert.match(JSON.stringify(blockedQuote.data), /quá hạn/u);
  assert.equal((await assessmentAt('2026-11-05T17:00:00Z')).score, 82);
  const after30Days = await assessmentAt('2026-11-06T17:00:00Z');
  assert.equal(after30Days.score, 80);
  assert.equal(after30Days.repaymentHistory.overdueDays, 31);

  await db.testnetInstallment.update({
    where: { requestId_number: { requestId: activeLoan.id, number: 2 } },
    data: { paidAt: new Date('2026-11-06T17:00:01Z') },
  });
  const caughtUp = await assessmentAt('2026-11-06T17:00:02Z');
  await call(restructuring + '/' + another.id + '/confirm', 409, managerLogin.cookie, {});
  const afterActualPayment = (await call(restructuring, 200, login.cookie)).data.find((row: { id: string }) => row.id === activeLoan.id);
  assert.equal(afterActualPayment.proposals.find((row: { id: string }) => row.id === another.id).status, 'STALE');
  assert.deepEqual(afterActualPayment.proposals.find((row: { id: string }) => row.id === proposal.id).proposedSchedule, deferred);
  assert.equal(caughtUp.score, 90);
  assert.deepEqual(caughtUp.repaymentHistory, { onTime: 1, due: 2, overdueDays: 0 });

  const settledAt = new Date('2026-11-07T16:59:59Z');
  await db.$transaction([
    db.testnetInstallment.update({
      where: { requestId_number: { requestId: activeLoan.id, number: 3 } },
      data: { paidAt: settledAt },
    }),
    db.sampleLoanRequest.update({
      where: { id: activeLoan.id },
      data: { status: 'SETTLED', escrow: { update: { settledAt } } },
    }),
  ]);
  scoringTime = settledAt;
  const recalculated = (await call(sample + '/case', 200, login.cookie)).data.assessment;
  assert.equal(recalculated.score, 91);
  assert.deepEqual(recalculated.repaymentHistory, { onTime: 2, due: 3, overdueDays: 0 });
  const afterSettlement = (await call(loans, 200, login.cookie)).data;
  assert.deepEqual(afterSettlement.assessment, recalculated);
  assert.deepEqual(afterSettlement.mine.find((item: { id: string }) => item.id === activeLoan.id).assessment, { score: 91, grade: 'A' });
  const nextQuote = (await call(loans + '/quote', 200, login.cookie, { principal: draft.principal, termMonths: draft.termMonths })).data;
  assert.deepEqual(nextQuote.assessment, { score: 91, grade: 'A' });
  assert.equal(nextQuote.savedLimit.termMonths, 3);
  assert.deepEqual((await call(loans, 200, login.cookie)).data.savedLimits, [nextQuote.savedLimit, sixMonths.savedLimit]);
  assert.equal(nextQuote.estimatedLimit, preview.estimatedLimit);
  assert.equal(nextQuote.remainingCash, preview.remainingCash);
  assert.equal((await call(loans, 200, lender)).data.assessment, null);
  const nextDraft = (await call(loans, 200, login.cookie, { ...draft, clientRequestId: randomUUID() })).data;
  assert.deepEqual(nextDraft.assessment, nextQuote.assessment);
  await call(loans + '/' + nextDraft.id + '/publish', 200, login.cookie, { expectedVersion: nextDraft.version, confirmTerms: true });
  assert.deepEqual((await call(loans, 200, lender)).data.marketplace[0].assessment, nextQuote.assessment);
  scoringTime = undefined;

  for (const profile of catalog.applicants.slice(0, 2)) {
    const enrollment = await call(auth + '/register', 201, undefined, { username: profile.id, password, role: 'BORROWER' });
    const key = Keypair.random();
    const { data: proof } = await call('/wallet/challenge', 200, enrollment.cookie, { address: key.publicKey() });
    const hash = createHash('sha256').update('Stellar Signed Message:\n').update(proof.message).digest();
    await call('/wallet/verify', 200, enrollment.cookie, { nonce: proof.nonce, signature: key.sign(hash).toString('base64') });
    let { data: caseData } = await call(sample + '/case', 200, enrollment.cookie, { applicantId: profile.id, consent: true });
    for (const templateId of profile.documents) {
      ({ data: caseData } = await call(sample + '/case/documents', 200, enrollment.cookie, { templateId, expectedVersion: caseData.version }));
    }
    ({ data: caseData } = await call(sample + '/case/submit', 200, enrollment.cookie, { expectedVersion: caseData.version }));
    const reviewPath = sample + '/review/cases/' + caseData.id + '/decisions';
    const decision = { decision: 'VERIFY', expectedVersion: caseData.version };
    const incomeMonths = [
      { month: '2026-08', declared: 20_000_000, received: 20_000_000, costs: 5_000_000 },
      { month: '2026-09', declared: 10_000_000, received: 9_000_000, costs: 5_000_000 },
      { month: '2026-10', declared: 10_000_000, received: 8_000_000, costs: 5_000_000 },
      { month: '2026-11', declared: 10_000_000, received: 8_000_000, costs: 5_000_000 },
    ];
    const customIncome = profile.id === 'salary-worker';
    if (customIncome) {
      scoringTime = new Date('2026-12-07T00:00:00Z');
      const lowIncome = incomeMonths.map((row, index) => index === 0 ? { ...row, received: 0 } : row);
      await call(reviewPath, 409, reviewer, { ...decision, incomeMonths: lowIncome });
      assert.equal((await call(sample + '/case', 200, enrollment.cookie)).data.assessment, null);
    }
    const { data: reviewed } = await call(reviewPath, 200, reviewer, customIncome ? { ...decision, incomeMonths } : decision);
    if (customIncome) {
      const persisted = (await call(sample + '/case', 200, enrollment.cookie)).data.assessment;
      assert.equal(persisted.incomeVerificationBps, 9_000);
      assert.deepEqual(persisted.months.map((row: { ratioBps: number }) => row.ratioBps), [10_000, 9_000, 8_000, 8_000]);
    }
    assert.equal(reviewed.assessment.grade, 'A');
    const { data: quote } = await call(loans + '/quote', 200, enrollment.cookie, { principal: 3_000_000, termMonths: 3 });
    assert.equal(quote.reason, null);
    assert(quote.estimatedLimit >= 3_000_000);
    if (profile.id !== 'salary-worker') continue;

    const defaultQueue = sample + '/review/defaults';
    await call(defaultQueue, 401);
    await call(defaultQueue, 403, enrollment.cookie);
    await call(defaultQueue, 403, lender);
    const delinquent = await db.sampleLoanRequest.create({ data: {
      ...draft, termMonths: 2, clientRequestId: randomUUID(), borrowerCaseId: caseData.id,
      settlementMode: 'TESTNET', status: 'DISBURSED', annualRateBps: 1_200,
      escrow: { create: {
        contractId: 'test-escrow', loanKey: randomUUID(), offerHash: 'test-default-review',
        lenderCaseId: lenderCase.id, lenderAddress: 'test-lender', borrowerAddress: 'test-borrower',
        disbursedAt: new Date('2026-12-06T17:00:00Z'),
        installments: { create: [
          { number: 1, principal: 1_500_000, interest: 30_000 },
          { number: 2, principal: 1_500_000, interest: 15_000 },
        ] },
      } },
    } });
    scoringTime = new Date('2027-04-07T16:59:59Z');
    assert.deepEqual((await call(defaultQueue, 200, reviewer)).data, []);
    scoringTime = new Date('2027-04-07T17:00:00Z');
    const queue = (await call(defaultQueue, 200, reviewer)).data;
    assert.equal(queue.length, 1);
    assert.equal(queue[0].requestId, delinquent.id);
    assert.equal(queue[0].status, 'DEFAULT_REVIEW');
    assert.equal(queue[0].overdueDays, 91);
    assert.equal(queue[0].outstandingPrincipal, 3_000_000);
    assert.equal(queue[0].outstandingInterest, 45_000);
    assert.equal(queue[0].reconciliation, 'UNAVAILABLE');
    assert.equal((await call(defaultQueue, 200, managerLogin.cookie)).data[0].requestId, delinquent.id);
    const overview = (await call(loans, 200, enrollment.cookie)).data;
    assert.equal(overview.mine[0].status, 'DISBURSED');
    assert.equal(overview.mine[0].riskStatus, 'DEFAULT_REVIEW');
    assert.equal(overview.canPublish, false);
    const updateDefault = defaultQueue + '/' + delinquent.id + '/decisions';
    const reviewInput = { action: 'REVIEW' as const, expectedVersion: delinquent.version, note: 'Đã kiểm tra dư nợ và lịch thanh toán.' };
    const confirmInput = { action: 'CONFIRM' as const, expectedVersion: delinquent.version, reviewedAt: scoringTime.toISOString(), note: 'Xác nhận vỡ nợ sau thẩm định.' };
    await call(updateDefault, 403, reviewer, confirmInput);
    await call(updateDefault, 403, managerLogin.cookie, reviewInput);
    await call(updateDefault, 403, lender, confirmInput);
    await call(updateDefault, 503, managerLogin.cookie, confirmInput);
    const ledger: DefaultReviewLedger = {
      deployment: { contractId: 'test-escrow', assetCode: 'TVND', assetIssuer: 'test', assetContractId: 'test' },
      reconcile: async () => {},
    };
    const clock = () => scoringTime!;
    const decide = (actor: { id: string }, input: Parameters<typeof decideDefault>[5]) =>
      decideDefault(db, clock, ledger, delinquent.id, actor.id, input);
    await assert.rejects(decide(manager, confirmInput), { status: 409 });
    const firstReview = await decide(staff, reviewInput);
    assert.equal(firstReview.review?.by, staff.username);

    await db.$transaction([
      db.testnetInstallment.update({
        where: { requestId_number: { requestId: delinquent.id, number: 1 } },
        data: { paidAt: scoringTime },
      }),
      db.sampleLoanRequest.update({ where: { id: delinquent.id }, data: { version: { increment: 1 } } }),
    ]);
    await assert.rejects(decide(manager, confirmInput), { status: 409 });
    assert.deepEqual((await call(defaultQueue, 200, reviewer)).data, []);
    const afterCatchUp = (await call(loans, 200, enrollment.cookie)).data;
    assert.equal(afterCatchUp.mine[0].status, 'DISBURSED');
    assert.equal(afterCatchUp.mine[0].riskStatus, undefined);
    assert(afterCatchUp.assessment.repaymentHistory.overdueDays > 0);
    assert.equal(afterCatchUp.canPublish, false);

    scoringTime = new Date('2027-05-08T17:00:00Z');
    const eligibleAgain = (await call(defaultQueue, 200, managerLogin.cookie)).data[0];
    assert.equal(eligibleAgain.review.current, false);
    const secondReview = await decide(staff, { ...reviewInput, expectedVersion: eligibleAgain.version });
    const finalInput = { ...confirmInput, expectedVersion: eligibleAgain.version, reviewedAt: secondReview.review!.at };
    await db.testnetEscrow.update({
      where: { requestId: delinquent.id },
      data: { pendingAction: 'REPAY', pendingHash: 'test-pending', pendingUntil: new Date(scoringTime.getTime() + 60_000) },
    });
    await assert.rejects(decide(manager, finalInput), { status: 409, message: /đang chờ đối soát/ });
    await db.testnetEscrow.update({ where: { requestId: delinquent.id }, data: { pendingAction: null, pendingHash: null, pendingUntil: null } });
    const confirmed = await decide(manager, finalInput);
    assert.equal(confirmed.status, 'DEFAULTED');
    assert.equal(confirmed.confirmation?.by, manager.username);
    assert.equal(confirmed.confirmation?.principal, 1_500_000);
    await assert.rejects(decide(manager, finalInput), { status: 409 });
    const afterConfirm = (await call(loans, 200, enrollment.cookie)).data;
    assert.equal(afterConfirm.mine[0].status, 'DISBURSED');
    assert.equal(afterConfirm.mine[0].riskStatus, 'DEFAULTED');
    assert.equal((await call(defaultQueue, 200, managerLogin.cookie)).data[0].status, 'DEFAULTED');

    const reserve = sample + '/review/reserve';
    const approve = reserve + '/claims/' + delinquent.id + '/approve';
    await call(reserve, 403, reviewer);
    await call(approve, 403, lender, {});
    await call(approve, 503, managerLogin.cookie, {});
    await call(reserve + '/claims/' + activeLoan.id + '/approve', 404, managerLogin.cookie, {});
    const initial = (await call(reserve, 200, managerLogin.cookie)).data;
    assert.equal(initial.balance, 10_000_000);
    assert.equal(initial.claims[0].status, 'PENDING_REVIEW');
    assert.equal(initial.claims[0].maximumSupport, 450_000);

    scoringTime = new Date('2027-05-31T16:59:59Z');
    await approveReserveClaim(db, clock, ledger, delinquent.id, manager.id);
    await assert.rejects(approveReserveClaim(db, clock, ledger, delinquent.id, manager.id), { status: 409 });
    const approved = (await call(reserve, 200, managerLogin.cookie)).data;
    assert.equal(approved.balance, initial.balance);
    assert.equal(approved.nextMonth, null);
    assert.equal(approved.claims[0].status, 'APPROVED');
    assert.equal(approved.claims[0].approvedMonth, '2027-05');
    await assert.rejects(payReserveBatch(db, clock, ledger, '2027-05', manager.id), { status: 409 });

    scoringTime = new Date('2027-05-31T17:00:00Z');
    assert.equal((await call(reserve, 200, managerLogin.cookie)).data.nextMonth, '2027-05');
    await call(reserve + '/batches/2027-05/pay', 403, reviewer, {});
    const simultaneous = await Promise.allSettled([
      payReserveBatch(db, clock, ledger, '2027-05', manager.id),
      payReserveBatch(db, clock, ledger, '2027-05', manager.id),
    ]);
    assert.equal(simultaneous.filter((result) => result.status === 'fulfilled').length, 1);
    await assert.rejects(payReserveBatch(db, clock, ledger, '2027-05', manager.id), { status: 409 });
    const paid = (await call(reserve, 200, managerLogin.cookie)).data;
    assert.equal(paid.balance, 9_550_000);
    assert.equal(paid.nextMonth, null);
    assert.equal(paid.claims[0].status, 'PAID_SIMULATED');
    assert.equal(paid.claims[0].outstandingPrincipal, 1_500_000);
    assert.equal(paid.batches[0].paidBy, manager.username);
    assert.equal(paid.batches[0].balanceBefore - paid.batches[0].balanceAfter, 450_000);
    assert.equal(paid.batches[0].claims[0].paidAmount, 450_000);
    scoringTime = undefined;
  }

  // Exercise the same Testnet routes with a controlled ledger and a signed request prepared before the limit drops.
  let chainNow = new Date();
  const fundedAt = chainNow;
  const acceptUntil = new Date(fundedAt.getTime() + 24 * 60 * 60 * 1_000);
  const lenderAddress = Keypair.random().publicKey();
  let unfundedLoanKey: string | undefined;
  await db.account.update({ where: { username: 'nguoi-cho-vay' }, data: { walletAddress: lenderAddress } });
  let submissions = 0;
  const preparedActions: { action: string; principal: number }[] = [];
  const testnet = new TestnetLoanEscrow(db, {
    deployment: { contractId: 'limit-test-escrow', assetIssuer: 'test', assetCode: 'TVND', assetContractId: 'test' },
    inspect: async (terms) => ({
      time: chainNow, snapshot: terms.loanKey === unfundedLoanKey ? null
        : { time: chainNow, phase: 'Funded', fundedAt, acceptUntil, disbursedAt: null, settledAt: null, paidAt: [] },
    }),
    prepare: async (action, _source, terms) => {
      preparedActions.push({ action, principal: terms.principal });
      return { xdr: 'test-signed-envelope-payload', hash: randomUUID(), feeStroops: '12000' };
    },
    submit: async () => { submissions++; return true; },
    confirmed: async () => true,
  });
  const chainApp = express().use(express.json()).use(sample, sampleOnboardingRouter(db, () => chainNow, undefined, testnet));
  const chainServer = chainApp.listen(0, '127.0.0.1');
  await once(chainServer, 'listening');
  t.after(() => new Promise<void>((resolve) => chainServer.close(() => resolve())));
  const chainBase = 'http://127.0.0.1:' + (chainServer.address() as AddressInfo).port;
  const chainCall = (path: string, status: number, cookie?: string, body?: object) => call(path, status, cookie, body, undefined, chainBase);
  const fundedLoan = () => db.sampleLoanRequest.create({ data: {
    ...draft, clientRequestId: randomUUID(), borrowerCaseId: record.id, settlementMode: 'TESTNET', status: 'FUNDED', annualRateBps: 1_200,
    escrow: { create: {
      contractId: testnet.deployment.contractId, loanKey: randomUUID(), offerHash: 'limit-test', fundedAt, acceptUntil,
      lenderCaseId: lenderCase.id, lenderAddress, borrowerAddress: wallet.publicKey(),
      installments: { create: preview.installments.map((row: { principal: number; interest: number }, index: number) => ({
        number: index + 1, principal: row.principal, interest: row.interest,
      })) },
    } },
  } });
  const beforeDrop = await fundedLoan();
  const afterDrop = await fundedLoan();
  const onRefresh = await fundedLoan();
  const chainRequest = (id: string) => loans + '/' + id + '/chain';
  const unheld = await db.sampleLoanRequest.create({ data: {
    ...draft, clientRequestId: randomUUID(), borrowerCaseId: record.id, settlementMode: 'TESTNET',
    status: 'OPEN_FOR_FUNDING', annualRateBps: 1_200, publishedAt: chainNow,
    fundingDeadline: new Date(chainNow.getTime() + 72 * 60 * 60 * 1_000),
  } });
  const releasePath = loans + '/' + unheld.id + '/reserve/release';
  const reservePath = loans + '/' + unheld.id + '/reserve';
  const chainHold = (await chainCall(reservePath, 200, lender, { expectedVersion: unheld.version })).data;
  const unsigned = (await chainCall(chainRequest(unheld.id) + '/prepare', 200, lender, {
    action: 'FUND', expectedVersion: chainHold.version, confirmTerms: true,
  })).data;
  unfundedLoanKey = (await db.testnetEscrow.findUniqueOrThrow({ where: { requestId: unheld.id } })).loanKey;
  await chainCall(releasePath, 409, lender, { expectedVersion: chainHold.version });
  chainNow = new Date(Date.parse(unsigned.expiresAt) + 1_000);
  const released = (await chainCall(releasePath, 200, lender, { expectedVersion: chainHold.version })).data;
  assert.equal(released.status, 'OPEN_FOR_FUNDING');
  assert.equal(await db.testnetEscrow.findUnique({ where: { requestId: unheld.id } }), null);
  await chainCall(chainRequest(unheld.id) + '/submit', 409, lender, { action: 'FUND', signedXdr: unsigned.xdr });
  await chainCall(reservePath, 409, lender, { expectedVersion: released.version });
  preparedActions.length = 0;
  const receive = { action: 'DISBURSE', confirmTerms: true };
  const { data: prepared } = await chainCall(chainRequest(beforeDrop.id) + '/prepare', 200, login.cookie, { ...receive, expectedVersion: beforeDrop.version });
  assert.equal(preparedActions[0].action, 'DISBURSE');
  await db.sampleIntakeCase.update({
    where: { id: record.id },
    data: { incomeEvidence: JSON.stringify({
      assessedOn: '2026-12-07',
      rows: ['2026-09', '2026-10', '2026-11'].map((month) => ({
        month, declared: 10_000_000, received: 10_000_000, costs: 7_000_000,
      })),
    }) },
  });
  await chainCall(chainRequest(beforeDrop.id) + '/submit', 409, login.cookie, { action: 'DISBURSE', signedXdr: prepared.xdr });
  await chainCall(chainRequest(afterDrop.id) + '/prepare', 409, login.cookie, { ...receive, expectedVersion: afterDrop.version });
  assert.equal(submissions, 0);
  assert.equal(preparedActions.length, 1);
  const refresh = (await chainCall(loans, 200, login.cookie)).data;
  for (const loanToCheck of [beforeDrop, afterDrop, onRefresh]) {
    const pendingRefund = refresh.mine.find((item: { id: string }) => item.id === loanToCheck.id);
    assert.equal(pendingRefund.status, 'REFUND_PENDING');
    assert(pendingRefund.refundLimit > 0 && pendingRefund.refundLimit < loanToCheck.principal);
    assert.equal(pendingRefund.annualRateBps, loanToCheck.annualRateBps);
    assert.equal(pendingRefund.escrow.acceptUntil, acceptUntil.toISOString());
    assert.equal((await db.testnetEscrow.findUniqueOrThrow({ where: { requestId: loanToCheck.id } })).pendingHash, null);
  }
  await chainCall(chainRequest(beforeDrop.id) + '/prepare', 409, lender, { action: 'REFUND', expectedVersion: beforeDrop.version + 1 });
  await chainCall(chainRequest(beforeDrop.id) + '/prepare', 200, login.cookie, { action: 'CANCEL', expectedVersion: beforeDrop.version + 1 });
  chainNow = acceptUntil;
  const refundPreview = await chainCall(chainRequest(afterDrop.id) + '/prepare', 200, lender, {
    action: 'REFUND', expectedVersion: afterDrop.version + 1,
  });
  assert.equal(refundPreview.data.destination, lenderAddress);
  assert.equal(refundPreview.data.feeStroops, '12000');
  assert.deepEqual(preparedActions.slice(1), [{ action: 'CANCEL', principal: 3_000_000 }, { action: 'REFUND', principal: 3_000_000 }]);

  await db.accountSession.updateMany({ where: { accountId: login.data.id }, data: { expiresAt: new Date(0) } });
  await call(auth + '/me', 401, login.cookie);
});
