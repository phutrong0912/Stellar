import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseConfig } from './config.js';
import { checkDatabaseReady, prisma } from './db.js';
import { checkStellarRpcReady } from './stellar.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../');

dotenv.config({ path: path.join(repoRoot, '.env') });

const config = parseConfig(process.env);
const app = createApp({
  config,
  sampleDb: prisma,
  checkDb: () => checkDatabaseReady(prisma),
  checkRpc: () => checkStellarRpcReady(config.stellarRpcUrl),
});

const server = app.listen(config.port, '127.0.0.1', () => {
  console.log(
    `[API] Running at http://127.0.0.1:${config.port} (Network: ${config.stellarNetwork})`
  );
});

async function shutdown(): Promise<void> {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
