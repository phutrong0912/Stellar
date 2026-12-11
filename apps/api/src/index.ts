import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseConfig } from './config.js';
import { checkDatabaseReady, prisma } from './db.js';
import { checkStellarRpcReady } from './stellar.js';
import { createApp, createTestnetServices } from './app.js';
import { startEscrowReconcileWorker } from './reconcileWorker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../');

dotenv.config({ path: path.join(repoRoot, '.env') });

const config = parseConfig(process.env);
const { escrow, reputation } = createTestnetServices(config, prisma);
const app = createApp({
  config,
  sampleDb: prisma,
  testnetEscrow: escrow,
  testnetReputation: reputation,
  checkDb: () => checkDatabaseReady(prisma),
  checkRpc: () => checkStellarRpcReady(config.stellarRpcUrl),
});

const reconcileWorker = escrow && config.reconcileIntervalMs > 0
  ? startEscrowReconcileWorker(escrow, config.reconcileIntervalMs)
  : null;

const server = app.listen(config.port, '127.0.0.1', () => {
  const mode = config.testnetEscrow ? 'TESTNET' : 'MOCK';
  console.log(
    `[API] Running at http://127.0.0.1:${config.port} (Network: ${config.stellarNetwork}, Settlement: ${mode})`
  );
  if (reconcileWorker) {
    console.log(`[Reconcile] Background worker active every ${config.reconcileIntervalMs}ms`);
  }
});

async function shutdown(): Promise<void> {
  server.close();
  await reconcileWorker?.stop();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
