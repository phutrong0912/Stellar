import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';

test('enforces request, reservation, full funding and refund rules by identity', async (t) => {
  const storage = fileURLToPath(new URL('../../../storage/', import.meta.url));
  await mkdir(storage, { recursive: true });
  const dir = await mkdtemp(join(storage, 'stellar-loan-requests-'));
  const file = join(dir, 'requests.db');
  await writeFile(file, '');
  const db = new PrismaClient({ datasourceUrl: 'file:' + file.replaceAll('\\', '/') });
  t.after(async () => { await db.$disconnect(); await rm(dir, { recursive: true, force: true }); });
  for (const name of ['001_sample_intake.sql', '002_sample_loan_requests.sql', '003_sample_loan_funding.sql', '004_accounts.sql', '005_wallet_and_demo_profiles.sql', '006_testnet_escrow.sql', '007_testnet_installments.sql', '008_default_decisions.sql', '010_monthly_income_and_limits.sql', '011_funded_limit_recheck.sql', '012_reservation_attempts.sql', '015_sample_document_attachments.sql']) {
    const sql = await readFile(new URL('../../../database/migrations/' + name, import.meta.url), 'utf8');
    for (const statement of sql.split(';').map((item) => item.trim()).filter(Boolean)) {
      await db.$executeRawUnsafe(statement);
    }
  }

  const start = Date.parse('2026-12-09T03:00:00Z');
  const minute = 60_000;
  const end = start + 72 * 60 * minute;
  let now = start;
  async function seed(applicantId: string, status = 'VERIFIED') {
    const token = randomBytes(32).toString('hex');
    await db.sampleIntakeCase.create({ data: {
      applicantId, status, name: applicantId, segment: 'Sample',
      ownerTokenHash: createHash('sha256').update(token).digest('hex'), updatedAt: new Date(start),
    } });
    return token;
  }

  const borrower = await seed('salary-worker');
  const sameIdentity = await seed('salary-worker');
  const lenderOne = await seed('independent-worker');
  const lenderTwo = await seed('small-business');
  const unverified = await seed('independent-worker', 'DRAFT');
  const app = createApp({
    config: parseConfig({}), sampleDb: db, legacySampleReviewerToken: randomBytes(32).toString('hex'), sampleLoanClock: () => new Date(now),
    checkDb: async () => ({ ok: true }), checkRpc: async () => ({ ok: true }),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1/sample-onboarding/loan-requests';
  async function call(path: string, token?: string, body?: object) {
    const response = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  }

  const terms = { clientRequestId: randomUUID(), principal: 3_000_000, termMonths: 3, purpose: 'LIVING_EXPENSES' };
  assert.equal((await call('')).status, 401);
  assert.equal((await call('', unverified, terms)).status, 403);
  assert.equal((await call('', lenderTwo, terms)).status, 409);
  assert.equal((await call('', borrower, { ...terms, principal: 3_000_001 })).status, 400);
  assert.equal((await call('', borrower, { ...terms, principal: 9_000_000 })).status, 409);
  const draft = await call('', borrower, terms);
  assert.equal(draft.status, 200);
  assert.equal(draft.body.status, 'DRAFT');
  assert.equal((await call('', borrower, terms)).body.id, draft.body.id);
  assert.deepEqual((await call('', lenderOne)).body.marketplace, []);
  const path = '/' + draft.body.id;
  assert.equal((await call(path + '/publish', borrower, { expectedVersion: 1 })).status, 400);
  const posted = await call(path + '/publish', borrower, { expectedVersion: 1, confirmTerms: true });
  assert.equal(posted.body.status, 'OPEN_FOR_FUNDING');
  assert.equal(posted.body.fundingDeadline, new Date(end).toISOString());
  assert.equal((await call(path + '/reserve', sameIdentity, { expectedVersion: 2 })).status, 403);
  const duplicateDraft = await call('', sameIdentity, terms);
  const duplicatePath = '/' + duplicateDraft.body.id;
  assert.equal((await call(duplicatePath + '/publish', sameIdentity, { expectedVersion: 1, confirmTerms: true })).status, 409);
  const postedAgain = await call(path + '/publish', borrower, { expectedVersion: 1, confirmTerms: true });
  assert.equal(postedAgain.body.fundingDeadline, posted.body.fundingDeadline);

  const attempts = await Promise.all([lenderOne, lenderTwo].map((token) =>
    call(path + '/reserve', token, { expectedVersion: 2 }),
  ));
  assert.deepEqual(attempts.map((item) => item.status).sort(), [200, 409]);
  const winner = attempts[0]!.status === 200 ? lenderOne : lenderTwo;
  const otherLender = winner === lenderOne ? lenderTwo : lenderOne;
  const reserved = attempts.find((result) => result.status === 200)!;
  assert.equal(reserved.body.reservationDeadline, new Date(start + 30 * minute).toISOString());
  assert.equal(reserved.body.isReservedByMe, true);
  now += 5 * minute;
  assert.equal((await call(path + '/reserve', winner, { expectedVersion: 2 })).body.reservationDeadline, reserved.body.reservationDeadline);

  now = start + 30 * minute;
  assert.equal((await call('', borrower)).body.mine[0].status, 'OPEN_FOR_FUNDING');
  assert.equal((await call(path + '/reserve', winner, { expectedVersion: 2 })).status, 409);
  const reopened = (await call('', winner)).body.marketplace[0];
  assert.equal(reopened.reservationUsed, true);
  assert.equal((await call(path + '/reserve', winner, { expectedVersion: reopened.version })).status, 409);
  now = end - 10 * minute;
  const open = (await call('', otherLender)).body.marketplace[0];
  const finalHold = await call(path + '/reserve', otherLender, { expectedVersion: open.version });
  assert.equal(finalHold.body.status, 'RESERVED');
  assert.equal(finalHold.body.reservationDeadline, new Date(end).toISOString());
  assert.equal((await call(path + '/cancel', otherLender, { expectedVersion: finalHold.body.version })).status, 404);
  now = end;
  assert.equal((await call('', borrower)).body.mine[0].status, 'EXPIRED');
  const newPost = await call(duplicatePath + '/publish', sameIdentity, { expectedVersion: 1, confirmTerms: true });
  assert.equal(newPost.body.status, 'OPEN_FOR_FUNDING');
  const cancelled = await call(duplicatePath + '/cancel', sameIdentity, { expectedVersion: newPost.body.version });
  assert.equal(cancelled.body.status, 'CANCELLED');
  assert.deepEqual((await call('', lenderTwo)).body.marketplace, []);

  // Fund close to the end of the funding window. The confirmation window starts at the actual lock.
  const fundedDraft = await call('', borrower, { ...terms, clientRequestId: randomUUID() });
  const fundedPath = '/' + fundedDraft.body.id;
  const fundedPost = await call(fundedPath + '/publish', borrower, { expectedVersion: 1, confirmTerms: true });
  const lastFundingTime = Date.parse(fundedPost.body.fundingDeadline);
  now = lastFundingTime - 10 * minute;
  const releasedHold = await call(fundedPath + '/reserve', lenderTwo, { expectedVersion: 2 });
  assert.equal((await call(fundedPath + '/reserve/release', lenderOne, { expectedVersion: releasedHold.body.version })).status, 409);
  const release = await call(fundedPath + '/reserve/release', lenderTwo, { expectedVersion: releasedHold.body.version });
  assert.equal(release.body.status, 'OPEN_FOR_FUNDING');
  assert.equal(release.body.reservationDeadline, null);
  assert.equal(release.body.fundingDeadline, fundedPost.body.fundingDeadline);
  assert.equal((await call(fundedPath + '/reserve', lenderTwo, { expectedVersion: release.body.version })).status, 409);
  const hold = await call(fundedPath + '/reserve', lenderOne, { expectedVersion: release.body.version });
  assert.equal((await call(fundedPath + '/reserve/release', lenderTwo, { expectedVersion: hold.body.version })).status, 409);
  assert.equal(hold.body.reservationDeadline, new Date(lastFundingTime).toISOString());
  const fundingInput = { expectedVersion: hold.body.version, principal: terms.principal, confirmTerms: true };

  assert.equal((await call(fundedPath + '/fund', lenderOne, { ...fundingInput, confirmTerms: false })).status, 400);
  assert.equal((await call(fundedPath + '/fund', lenderTwo, fundingInput)).status, 403);
  assert.equal((await call(fundedPath + '/fund', lenderOne, { ...fundingInput, principal: 2_999_999 })).status, 409);
  assert.equal((await call('', lenderOne)).body.availableSampleFunds, 10_000_000);
  now = lastFundingTime - minute;
  const fundedAt = now;
  const fundingResponses = await Promise.all([1, 2].map(() => call(fundedPath + '/fund', lenderOne, fundingInput)));
  assert.deepEqual(fundingResponses.map(({ status }) => status), [200, 200]);
  const funded = fundingResponses[0]!;
  assert.equal(funded.body.status, 'FUNDED');
  assert.equal((await call(fundedPath + '/reserve/release', lenderOne, { expectedVersion: funded.body.version })).status, 409);
  assert.equal(funded.body.funding.fundedAt, new Date(fundedAt).toISOString());
  const confirmationEnd = fundedAt + 24 * 60 * minute;
  assert.equal(funded.body.funding.confirmationDeadline, new Date(confirmationEnd).toISOString());
  assert.equal((await call('', lenderOne)).body.availableSampleFunds, 7_000_000);
  assert.equal(await db.sampleLoanFunding.count(), 1);
  assert.equal((await call(fundedPath + '/refund', lenderTwo, { expectedVersion: funded.body.version })).status, 403);
  assert.equal((await call(fundedPath + '/refund', lenderOne, { expectedVersion: funded.body.version })).status, 409);

  now = lastFundingTime;
  assert.equal((await call('', lenderOne)).body.lending[0].status, 'FUNDED');
  now = confirmationEnd - 1;
  assert.equal((await call('', lenderOne)).body.lending[0].status, 'FUNDED');
  now = confirmationEnd;
  const dueRefund = (await call('', lenderOne)).body.lending[0];
  assert.equal(dueRefund.status, 'REFUND_PENDING');
  const stillBlocked = await call('', sameIdentity, { ...terms, clientRequestId: randomUUID() });
  const secondPath = '/' + stillBlocked.body.id;
  assert.equal((await call(secondPath + '/publish', sameIdentity, { expectedVersion: 1, confirmTerms: true })).status, 409);
  const refunds = await Promise.all([1, 2].map(() =>
    call(fundedPath + '/refund', lenderOne, { expectedVersion: dueRefund.version }),
  ));
  assert.deepEqual(refunds.map(({ status }) => status), [200, 200]);
  assert.deepEqual(refunds.map(({ body }) => body.status), ['REFUNDED', 'REFUNDED']);
  assert.equal((await call('', lenderOne)).body.availableSampleFunds, 10_000_000);
  assert.equal((await call('', lenderTwo)).body.availableSampleFunds, 10_000_000);

  const secondPost = await call(secondPath + '/publish', sameIdentity, { expectedVersion: 1, confirmTerms: true });
  assert.equal(secondPost.body.status, 'OPEN_FOR_FUNDING');
  const secondHold = await call(secondPath + '/reserve', lenderOne, { expectedVersion: 2 });
  await db.sampleFundingWallet.update({ where: { applicantId: 'independent-worker' }, data: { available: 2_000_000 } });
  assert.equal((await call(secondPath + '/fund', lenderOne, { ...fundingInput, expectedVersion: secondHold.body.version })).status, 409);
  assert.equal(await db.sampleLoanFunding.count(), 1);
  assert.equal((await call('', lenderOne)).body.availableSampleFunds, 2_000_000);
  await db.sampleFundingWallet.update({ where: { applicantId: 'independent-worker' }, data: { available: 10_000_000 } });
  const secondFund = await call(secondPath + '/fund', lenderOne, { ...fundingInput, expectedVersion: secondHold.body.version });
  const cancelFunded = await call(secondPath + '/cancel', sameIdentity, { expectedVersion: secondFund.body.version });
  assert.equal(cancelFunded.body.status, 'REFUND_PENDING');
  const cancelRefund = await call(secondPath + '/refund', lenderOne, { expectedVersion: cancelFunded.body.version });
  assert.equal(cancelRefund.body.status, 'REFUNDED');
  assert.equal((await call('', lenderOne)).body.availableSampleFunds, 10_000_000);

  now = start + 30 * 24 * 60 * minute;
  assert.equal((await call('', borrower)).body.canPublish, false);
  assert.equal((await call('', borrower, { ...terms, clientRequestId: randomUUID() })).status, 409);
});
