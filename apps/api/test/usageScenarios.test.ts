import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { Keypair } from '@stellar/stellar-sdk';
import { createReviewer } from '../src/accounts.js';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';

const migrations = [
  '001_sample_intake.sql', '002_sample_loan_requests.sql', '003_sample_loan_funding.sql',
  '004_accounts.sql', '005_wallet_and_demo_profiles.sql', '006_testnet_escrow.sql',
  '007_testnet_installments.sql', '008_default_decisions.sql', '009_reserve_fund.sql',
  '010_monthly_income_and_limits.sql', '011_funded_limit_recheck.sql',
  '012_reservation_attempts.sql', '013_prepayment_simulation.sql',
  '014_restructure_proposals.sql', '015_sample_document_attachments.sql',
];

const minimalPng = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f80f00000101000518d84e0000000049454e44ae426082',
  'hex',
);

test('usage scenarios: auth validation, logout revocation, SEP-53 wallet rules, encrypted document access, and RBAC', async (t) => {
  const storage = fileURLToPath(new URL('../../../storage/', import.meta.url));
  await mkdir(storage, { recursive: true });
  const dir = await mkdtemp(join(storage, 'stellar-usage-'));
  const filename = join(dir, 'usage.db');
  await writeFile(filename, '');
  const db = new PrismaClient({ datasourceUrl: 'file:' + filename.replaceAll('\\', '/') });
  t.after(async () => { await db.$disconnect(); await rm(dir, { recursive: true, force: true }); });

  for (const name of migrations) {
    const sql = await readFile(new URL('../../../database/migrations/' + name, import.meta.url), 'utf8');
    for (const statement of sql.split(';').map((entry) => entry.trim()).filter(Boolean)) {
      await db.$executeRawUnsafe(statement);
    }
  }

  const server = createApp({
    config: parseConfig({ SAMPLE_DOCUMENT_KEY: randomBytes(32).toString('hex') }),
    sampleDb: db,
    checkDb: async () => ({ ok: true }),
    checkRpc: async () => ({ ok: true }),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1';

  async function call(path: string, expectedStatus: number, cookie?: string, body?: object, headers?: Record<string, string>) {
    const res = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    assert.equal(res.status, expectedStatus, `${path} expected ${expectedStatus} got ${res.status}: ${JSON.stringify(data)}`);
    return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }

  const password = 'UsageScenarioPassword123!';

  // 1. Auth input validation & session logout revocation
  await call('/auth/register', 400, undefined, { username: 'ab', password, role: 'BORROWER' });
  await call('/auth/register', 400, undefined, { username: 'valid-user', password: 'short', role: 'BORROWER' });
  const b1 = await call('/auth/register', 201, undefined, { username: 'usage-borrower', password, role: 'BORROWER' });
  await call('/auth/me', 200, b1.cookie);
  await call('/auth/logout', 200, b1.cookie, {});
  await call('/auth/me', 401, b1.cookie);

  const borrowerCookie = (await call('/auth/login', 200, undefined, { username: 'usage-borrower', password })).cookie;
  const lenderCookie = (await call('/auth/register', 201, undefined, { username: 'usage-lender', password, role: 'LENDER' })).cookie;
  await createReviewer(db, 'usage-reviewer', password, 'REVIEWER');
  await createReviewer(db, 'usage-manager', password, 'RISK_MANAGER');
  const reviewerCookie = (await call('/auth/login', 200, undefined, { username: 'usage-reviewer', password })).cookie;
  const managerCookie = (await call('/auth/login', 200, undefined, { username: 'usage-manager', password })).cookie;

  // 2. Cross-role RBAC enforcement
  for (const cookie of [borrowerCookie, lenderCookie]) {
    await call('/sample-onboarding/review/cases', 403, cookie);
    await call('/sample-onboarding/review/defaults', 403, cookie);
    await call('/sample-onboarding/review/reserve', 403, cookie);
  }
  await call('/sample-onboarding/review/reserve', 403, reviewerCookie);
  await call('/sample-onboarding/review/reserve', 200, managerCookie);

  // 3. SEP-53 wallet challenge/verify rules: invalid address, wrong signature, replay nonce, duplicate wallet across accounts
  await call('/wallet/challenge', 400, borrowerCookie, { address: 'INVALID_STELLAR_ADDRESS' });
  const borrowerKp = Keypair.random();
  const wrongKp = Keypair.random();
  const ch = await call('/wallet/challenge', 200, borrowerCookie, { address: borrowerKp.publicKey() });
  const hash = createHash('sha256').update('Stellar Signed Message:\n').update(ch.data.message).digest();

  const badSig = wrongKp.sign(hash).toString('base64');
  await call('/wallet/verify', 400, borrowerCookie, { nonce: ch.data.nonce, signature: badSig });

  const goodSig = borrowerKp.sign(hash).toString('base64');
  const linked = await call('/wallet/verify', 200, borrowerCookie, { nonce: ch.data.nonce, signature: goodSig });
  assert.equal(linked.data.walletAddress, borrowerKp.publicKey());

  // Replaying consumed nonce must fail
  await call('/wallet/verify', 409, borrowerCookie, { nonce: ch.data.nonce, signature: goodSig });

  // Another account cannot link the same wallet address
  const dupCh = await call('/wallet/challenge', 200, lenderCookie, { address: borrowerKp.publicKey() });
  const dupHash = createHash('sha256').update('Stellar Signed Message:\n').update(dupCh.data.message).digest();
  await call('/wallet/verify', 409, lenderCookie, {
    nonce: dupCh.data.nonce,
    signature: borrowerKp.sign(dupHash).toString('base64'),
  });

  // 4. Encrypted document upload validation & owner/reviewer access isolation
  const created = await call('/sample-onboarding/case', 200, borrowerCookie, { applicantId: 'new-enterprise', consent: true });
  const uploadUrl = `${base}/sample-onboarding/case/document-files?expectedVersion=${created.data.version}&templateId=business-registration&fileName=gpkd.png`;

  const wrongType = await fetch(uploadUrl, {
    method: 'POST',
    headers: { Cookie: borrowerCookie!, 'Content-Type': 'text/plain' },
    body: Buffer.from('not-an-image'),
  });
  assert.ok(wrongType.status === 400 || wrongType.status === 415);

  const emptyFile = await fetch(uploadUrl, {
    method: 'POST',
    headers: { Cookie: borrowerCookie!, 'Content-Type': 'image/png' },
    body: Buffer.alloc(0),
  });
  assert.equal(emptyFile.status, 415);

  const spoofedPng = await fetch(uploadUrl, {
    method: 'POST',
    headers: { Cookie: borrowerCookie!, 'Content-Type': 'image/png' },
    body: Buffer.from('not-actually-a-png'),
  });
  assert.equal(spoofedPng.status, 415);

  const validUpload = await fetch(uploadUrl, {
    method: 'POST',
    headers: { Cookie: borrowerCookie!, 'Content-Type': 'image/png' },
    body: minimalPng,
  });
  assert.equal(validUpload.status, 201);
  const updatedCase = await validUpload.json();
  const docId = updatedCase.documents[0].id;

  // Owner can download exact decrypted bytes
  const ownerDownload = await fetch(`${base}/sample-onboarding/case/document-files/${docId}`, {
    headers: { Cookie: borrowerCookie! },
  });
  assert.equal(ownerDownload.status, 200);
  assert.deepEqual(Buffer.from(await ownerDownload.arrayBuffer()), minimalPng);

  // Lender cannot access borrower's document
  const lenderDownload = await fetch(`${base}/sample-onboarding/case/document-files/${docId}`, {
    headers: { Cookie: lenderCookie! },
  });
  assert.equal(lenderDownload.status, 403);

  // Reviewer can download after submission
  const submitted = await call('/sample-onboarding/case/submit', 200, borrowerCookie, { expectedVersion: updatedCase.version });
  const reviewerDownload = await fetch(`${base}/sample-onboarding/review/cases/${submitted.data.id}/document-files/${docId}`, {
    headers: { Cookie: reviewerCookie! },
  });
  assert.equal(reviewerDownload.status, 200);
  assert.deepEqual(Buffer.from(await reviewerDownload.arrayBuffer()), minimalPng);
});
