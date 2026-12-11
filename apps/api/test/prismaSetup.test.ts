import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

test('Prisma passes a schema path with spaces and works without the Windows system temp directory', async () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const storage = join(root, 'storage');
  await mkdir(storage, { recursive: true });
  const temp = await mkdtemp(join(storage, 'prisma setup & schema-'));
  const schema = join(temp, 'schema.prisma');
  const unavailableTemp = join(temp, 'unavailable');
  const dbFile = join(temp, 'setup.db');
  const env = {
    ...process.env,
    DATABASE_URL: 'file:./setup.db',
    ...(process.platform === 'win32' ? { TEMP: unavailableTemp, TMP: unavailableTemp } : {}),
  };

  try {
    await copyFile(join(root, 'apps', 'api', 'prisma', 'schema.prisma'), schema);
    const output = execFileSync(process.execPath, [
      join(root, 'scripts', 'prisma.mjs'), 'db', 'push', '--skip-generate', '--schema', schema,
    ], { cwd: root, env, encoding: 'utf8' });
    assert.match(output, /database is now in sync/i);

    const client = new PrismaClient({ datasourceUrl: 'file:' + dbFile.replaceAll('\\', '/') });
    try {
      assert.equal(await client.sampleIntakeCase.count(), 0);
    } finally {
      await client.$disconnect();
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
