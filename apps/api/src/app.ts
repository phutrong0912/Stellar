import express, { type Express } from 'express';
import cors from 'cors';
import type {
  HealthResponse,
  ReadyResponse,
  StellarConfigResponse,
} from '@stellar-p2p/shared';
import type { PrismaClient } from '@prisma/client';
import { sampleOnboardingRouter } from './sampleOnboarding.js';
import { accountRouter } from './accounts.js';
import { walletRouter } from './wallet.js';
import { TestnetEscrowRpc } from './testnetEscrowRpc.js';
import { TestnetLoanEscrow } from './testnetLoanEscrow.js';
import { TestnetReputation } from './testnetReputation.js';
import type { AppConfig } from './config.js';

export interface AppDependencies {
  config: AppConfig;
  sampleDb?: PrismaClient;
  sampleLoanClock?: () => Date;
  legacySampleReviewerToken?: string;
  testnetEscrow?: TestnetLoanEscrow;
  testnetReputation?: TestnetReputation;
  checkDb: () => Promise<{ ok: boolean; error?: string }>;
  checkRpc: () => Promise<{
    ok: boolean;
    passphrase?: string;
    latestLedger?: number;
    error?: string;
  }>;
}

export function createTestnetServices(config: AppConfig, sampleDb: PrismaClient) {
  const deployment = config.testnetEscrow;
  const registry = config.testnetReputation;
  const reputation = registry ? new TestnetReputation(sampleDb, config.stellarRpcUrl,
    registry.contractId, registry.oracleSecret, registry.commitmentKey) : undefined;
  const escrow = deployment ? new TestnetLoanEscrow(sampleDb,
    new TestnetEscrowRpc(config.stellarRpcUrl, deployment.contractId, deployment.assetIssuer,
      deployment.signerSecret, registry?.contractId),
    reputation) : undefined;
  return { escrow, reputation };
}

function buildAllowedOrigins(webOrigin: string): string[] {
  const origins = new Set(
    webOrigin
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
  for (const origin of Array.from(origins)) {
    if (origin.includes('://localhost:')) {
      origins.add(origin.replace('://localhost:', '://127.0.0.1:'));
    } else if (origin.includes('://127.0.0.1:')) {
      origins.add(origin.replace('://127.0.0.1:', '://localhost:'));
    }
  }
  return Array.from(origins);
}

export function createApp({
  config,
  checkDb,
  checkRpc,
  sampleDb,
  sampleLoanClock,
  legacySampleReviewerToken,
  testnetEscrow,
  testnetReputation,
}: AppDependencies): Express {
  const app = express();
  const allowedOrigins = buildAllowedOrigins(config.webOrigin);

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/v1/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      network: config.stellarNetwork,
      timestamp: new Date().toISOString(),
    };
    res.status(200).json(body);
  });

  app.get('/v1/health/ready', async (_req, res) => {
    const [database, stellarRpc] = await Promise.all([checkDb(), checkRpc()]);
    const allOk = database.ok && stellarRpc.ok;

    const body: ReadyResponse = {
      status: allOk ? 'ready' : 'degraded',
      network: config.stellarNetwork,
      checks: {
        database,
        stellarRpc,
      },
      timestamp: new Date().toISOString(),
    };

    res.status(allOk ? 200 : 503).json(body);
  });

  app.get('/v1/config/stellar', (_req, res) => {
    const body: StellarConfigResponse = {
      network: config.stellarNetwork,
      rpcUrl: config.stellarRpcUrl,
      horizonUrl: config.stellarHorizonUrl,
      reputationContractId: config.reputationContractId,
      escrowContractId: config.escrowContractId,
      settlementMode: config.testnetEscrow ? 'TESTNET' : 'MOCK',
      assetCode: config.assetCode,
      assetSacId: config.assetSacId,
      ...(config.testnetEscrow ? { assetIssuer: config.testnetEscrow.assetIssuer } : {}),
      decimals: config.assetDecimals,
    };
    res.status(200).json(body);
  });

  if (sampleDb) {
    app.use(['/v1/auth', '/v1/wallet', '/v1/sample-onboarding'], (req, res, next) => {
      const origin = req.get('Origin');
      if (req.method === 'POST' && origin && !allowedOrigins.includes(origin)) {
        res.status(403).json({ message: 'Nguồn gửi yêu cầu không hợp lệ.' });
        return;
      }
      next();
    });
    app.use('/v1/auth', accountRouter(sampleDb));
    app.use('/v1/wallet', walletRouter(sampleDb, config.webOrigin));
    const created = testnetEscrow || testnetReputation
      ? { escrow: testnetEscrow, reputation: testnetReputation }
      : createTestnetServices(config, sampleDb);
    app.use('/v1/sample-onboarding', sampleOnboardingRouter(sampleDb, sampleLoanClock, legacySampleReviewerToken,
      created.escrow, config.sampleDocumentKey, created.reputation));
  }

  return app;
}
