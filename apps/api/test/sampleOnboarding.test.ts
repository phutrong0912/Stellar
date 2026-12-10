import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { parseConfig } from '../src/config.js';

const token = () => randomBytes(32).toString('hex');

test('persists the sample application through review, supplementation and a final decision', async (t) => {
  const storage = fileURLToPath(new URL('../../../storage/', import.meta.url));
  await mkdir(storage, { recursive: true });
  const dir = await mkdtemp(join(storage, 'stellar-sample-intake-'));
  const dbPath = join(dir, 'intake.db');
  await writeFile(dbPath, '');
  const dbUrl = 'file:' + dbPath.replaceAll('\\', '/');
  const db = new PrismaClient({ datasourceUrl: dbUrl });
  t.after(async () => { await db.$disconnect(); await rm(dir, { recursive: true, force: true }); });
  for (const name of ['001_sample_intake.sql', '002_sample_loan_requests.sql', '004_accounts.sql', '005_wallet_and_demo_profiles.sql', '010_monthly_income_and_limits.sql', '015_sample_document_attachments.sql']) {
    const migration = await readFile(new URL('../../../database/migrations/' + name, import.meta.url), 'utf8');
    for (const statement of migration.split(';').map((entry) => entry.trim()).filter(Boolean)) {
      await db.$executeRawUnsafe(statement);
    }
  }
  const borrower = token();
  const reviewer = token();
  const outsider = token();
  const app = createApp({
    config: parseConfig({}), legacySampleReviewerToken: reviewer,
    checkDb: async () => ({ ok: true }),
    checkRpc: async () => ({ ok: true }),
    sampleDb: db,
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1/sample-onboarding';

  async function call(path: string, key?: string, body?: object) {
    const result = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: result.status, body: await result.json() };
  }

  try {
    const catalog = await call('/catalog');
    assert.equal(catalog.status, 200);
    assert.equal(catalog.body.reviewEnabled, true);
    assert.equal((await call('/case')).status, 401);
    assert.equal((await call('/review/cases', borrower)).status, 403);
    assert.equal((await call('/case', reviewer, { applicantId: 'salary-worker' })).status, 403);

    const created = await call('/case', borrower, { applicantId: 'salary-worker' });
    assert.equal(created.status, 200);
    const id = created.body.id as string;
    const reviewPath = '/review/cases/' + id;
    assert.equal(created.body.status, 'DRAFT');
    assert.equal(created.body.version, 1);
    assert.equal('ownerTokenHash' in created.body, false);
    assert.equal((await call('/case', borrower, { applicantId: 'salary-worker' })).body.id, id);
    assert.equal((await call('/case', outsider)).status, 404);
    assert.equal((await call(reviewPath, reviewer)).status, 404);
    assert.equal((await call('/case/submit', borrower, { expectedVersion: 1 })).status, 409);

    const competing = await Promise.all([
      call('/case/documents', borrower, { expectedVersion: 1, templateId: 'bank-statement' }),
      call('/case/documents', borrower, { expectedVersion: 1, templateId: 'bank-statement' }),
    ]);
    assert.deepEqual(competing.map((result) => result.status).sort(), [200, 409]);
    assert.equal((await call('/case/documents', borrower, { expectedVersion: 2, templateId: 'bank-statement' })).status, 409);
    assert.equal((await call('/case/submit', borrower, { expectedVersion: 2 })).body.status, 'SUBMITTED');
    assert.equal((await call('/case/documents', borrower, { expectedVersion: 3, templateId: 'payroll' })).status, 409);

    const queue = await call('/review/cases', reviewer);
    assert.deepEqual(queue.body.map((item: { id: string }) => item.id), [id]);
    assert.equal((await call(reviewPath + '/decisions', borrower, { expectedVersion: 3, decision: 'VERIFY' })).status, 403);
    assert.equal((await call(reviewPath + '/decisions', reviewer, { expectedVersion: 3, decision: 'REQUEST_INFO', note: '  ' })).status, 400);
    const requested = await call(reviewPath + '/decisions', reviewer, {
      expectedVersion: 3, decision: 'REQUEST_INFO', note: 'Bổ sung sao kê mẫu có đủ các kỳ.',
    });
    assert.equal(requested.body.status, 'NEEDS_INFO');
    assert.equal((await call('/case', borrower)).body.history.at(-1).note, 'Bổ sung sao kê mẫu có đủ các kỳ.');
    assert.equal((await call('/case/submit', borrower, { expectedVersion: 4 })).status, 409);

    const replacement = await call('/case/documents', borrower, { expectedVersion: 4, templateId: 'bank-statement' });
    assert.deepEqual(replacement.body.documents.map((doc: { status: string }) => doc.status), ['SUPERSEDED', 'PENDING']);
    assert.equal((await call('/case/submit', borrower, { expectedVersion: 5 })).body.status, 'SUBMITTED');
    assert.equal((await call(reviewPath + '/decisions', reviewer, { expectedVersion: 3, decision: 'VERIFY' })).status, 409);
    const verified = await call(reviewPath + '/decisions', reviewer, { expectedVersion: 6, decision: 'VERIFY' });
    assert.equal(verified.body.status, 'VERIFIED');
    assert.deepEqual(verified.body.documents.map((doc: { status: string }) => doc.status), ['SUPERSEDED', 'VERIFIED']);
    assert.equal((await call(reviewPath + '/decisions', reviewer, { expectedVersion: 7, decision: 'REJECT', note: 'Mẫu' })).status, 409);
    assert.deepEqual(verified.body.history.map((event: { action: string }) => event.action), [
      'CREATED', 'DOCUMENT_ADDED', 'SUBMITTED', 'REQUEST_INFO', 'DOCUMENT_ADDED', 'SUBMITTED', 'VERIFY',
    ]);

    const another = await call('/case', outsider, { applicantId: 'small-business' });
    await call('/case/documents', outsider, { expectedVersion: 1, templateId: 'sales-invoice' });
    await call('/case/submit', outsider, { expectedVersion: 2 });
    const rejected = await call('/review/cases/' + another.body.id + '/decisions', reviewer, {
      expectedVersion: 3, decision: 'REJECT', note: 'Chứng từ mẫu không hợp lệ.',
    });
    assert.equal(rejected.body.status, 'REJECTED');
    assert.equal(rejected.body.documents[0].status, 'REJECTED');
    assert.equal((await call('/case', borrower)).body.id, id);

    const reopened = new PrismaClient({ datasourceUrl: dbUrl });
    try {
      const saved = await reopened.sampleIntakeCase.findUniqueOrThrow({
        where: { id }, include: { documents: true, events: true },
      });
      assert.equal(saved.status, 'VERIFIED');
      assert.equal(saved.documents.length, 2);
      assert.equal(saved.events.length, 7);
    } finally {
      await reopened.$disconnect();
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
