import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { createReviewer } from '../src/accounts.js';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';

test('registers, logs in and enforces three account roles through a sample funding and refund', async (t) => {
  const storage = fileURLToPath(new URL('../../../storage/', import.meta.url));
  await mkdir(storage, { recursive: true });
  const dir = await mkdtemp(join(storage, 'stellar-accounts-'));
  const filename = join(dir, 'accounts.db');
  await writeFile(filename, '');
  const db = new PrismaClient({ datasourceUrl: 'file:' + filename.replaceAll('\\', '/') });
  t.after(async () => { await db.$disconnect(); await rm(dir, { recursive: true, force: true }); });
  for (const name of ['001_sample_intake.sql', '002_sample_loan_requests.sql', '003_sample_loan_funding.sql', '004_accounts.sql']) {
    const sql = await readFile(new URL('../../../database/migrations/' + name, import.meta.url), 'utf8');
    for (const statement of sql.split(';').map((entry) => entry.trim()).filter(Boolean)) {
      await db.$executeRawUnsafe(statement);
    }
  }
  const server = createApp({
    config: parseConfig({}), sampleDb: db,
    checkDb: async () => ({ ok: true }), checkRpc: async () => ({ ok: true }),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1';
  async function call(path: string, status: number, cookie?: string, body?: object, extraHeaders?: Record<string, string>) {
    const response = await fetch(base + path, {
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
  await createReviewer(db, 'nguoi-duyet', password);
  const reviewer = (await call(auth + '/login', 200, undefined, { username: 'nguoi-duyet', password })).cookie;
  const borrower = register.cookie;
  await call(sample + '/review/cases', 403, borrower);
  await call(sample + '/case', 403, lender);
  await call(loans, 403, reviewer);
  await call(loans, 403, borrower);
  let { data: record } = await call(sample + '/case', 200, borrower, { applicantId: 'salary-worker' });
  ({ data: record } = await call(sample + '/case/documents', 200, borrower, { templateId: 'bank-statement', expectedVersion: record.version }));
  ({ data: record } = await call(sample + '/case/submit', 200, borrower, { expectedVersion: record.version }));
  await call(sample + '/review/cases/' + record.id + '/decisions', 403, lender, { decision: 'VERIFY', expectedVersion: record.version });
  await call(sample + '/review/cases/' + record.id + '/decisions', 200, reviewer, { decision: 'VERIFY', expectedVersion: record.version });
  await call(auth + '/logout', 200, borrower, {});
  await call(auth + '/me', 401, borrower);
  const login = await call(auth + '/login', 200, undefined, { username: 'NGUOI.VAY', password });
  assert.equal((await call(sample + '/case', 200, login.cookie)).data.id, record.id);
  const draft = { principal: 3_000_000, termMonths: 3, purpose: 'LIVING_EXPENSES', clientRequestId: randomUUID() };
  await call(loans, 403, lender, draft);
  const { data: loan } = await call(loans, 200, login.cookie, draft);
  const request = loans + '/' + loan.id;
  const { data: published } = await call(request + '/publish', 200, login.cookie, { expectedVersion: loan.version, confirmTerms: true });
  assert.equal((await call(loans, 200, login.cookie)).data.marketplace.length, 0);
  assert.equal((await call(loans, 200, lender)).data.marketplace[0].id, loan.id);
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

  await db.accountSession.updateMany({ where: { accountId: login.data.id }, data: { expiresAt: new Date(0) } });
  await call(auth + '/me', 401, login.cookie);
});
