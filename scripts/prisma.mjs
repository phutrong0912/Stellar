import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareWindowsSqliteFile, prismaProcessEnv } from './prisma-env.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const apiDir = path.join(rootDir, 'apps', 'api');

function loadRootEnv() {
  const env = { ...process.env };
  const envPath = path.join(rootDir, '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in env)) {
        env[key] = value;
      }
    }
  }
  if (!env.DATABASE_URL) {
    env.DATABASE_URL = 'file:./dev.db';
  }
  return env;
}

const require = createRequire(path.join(apiDir, 'package.json'));
const prismaCli = require.resolve('prisma/build/index.js');
const args = process.argv.slice(2);
const env = prismaProcessEnv(loadRootEnv(), rootDir);
prepareWindowsSqliteFile(args, env.DATABASE_URL, apiDir);
const result = spawnSync(process.execPath, [prismaCli, ...args], {
  cwd: apiDir,
  env,
  stdio: 'inherit',
  windowsHide: true,
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
