import { z } from 'zod';
import type { StellarNetwork } from '@stellar-p2p/shared';

const envSchema = z.object({
  SAMPLE_REVIEWER_TOKEN: z.union([z.literal(''), z.string().regex(/^[0-9a-f]{64}$/)]).default(''),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  STELLAR_NETWORK: z.string().default('TESTNET'),
  STELLAR_RPC_URL: z.string().url().default('https://soroban-testnet.stellar.org'),
  STELLAR_HORIZON_URL: z.string().url().default('https://horizon-testnet.stellar.org'),
  REPUTATION_CONTRACT_ID: z.string().optional().default(''),
  ESCROW_CONTRACT_ID: z.string().optional().default(''),
  ASSET_CODE: z.string().min(1).max(12).default('USDC'),
  ASSET_SAC_ID: z.string().optional().default(''),
  ASSET_DECIMALS: z.coerce.number().int().min(0).max(18).default(7),
});

export interface AppConfig {
  port: number;
  sampleReviewerToken: string | null;
  webOrigin: string;
  databaseUrl: string;
  stellarNetwork: StellarNetwork;
  stellarRpcUrl: string;
  stellarHorizonUrl: string;
  reputationContractId: string | null;
  escrowContractId: string | null;
  assetCode: string;
  assetSacId: string | null;
  assetDecimals: number;
}

export function parseConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);

  if (parsed.STELLAR_NETWORK.toUpperCase() !== 'TESTNET') {
    throw new Error(
      `Unsupported STELLAR_NETWORK="${parsed.STELLAR_NETWORK}". Only TESTNET is permitted in MVP/demo environments.`
    );
  }

  return {
    port: parsed.PORT,
    sampleReviewerToken: parsed.SAMPLE_REVIEWER_TOKEN || null,
    webOrigin: parsed.WEB_ORIGIN,
    databaseUrl: parsed.DATABASE_URL,
    stellarNetwork: 'TESTNET',
    stellarRpcUrl: parsed.STELLAR_RPC_URL,
    stellarHorizonUrl: parsed.STELLAR_HORIZON_URL,
    reputationContractId: parsed.REPUTATION_CONTRACT_ID || null,
    escrowContractId: parsed.ESCROW_CONTRACT_ID || null,
    assetCode: parsed.ASSET_CODE,
    assetSacId: parsed.ASSET_SAC_ID || null,
    assetDecimals: parsed.ASSET_DECIMALS,
  };
}
