import { z } from 'zod';
import { Asset, Networks, StrKey } from '@stellar/stellar-sdk';
import type { StellarNetwork } from '@stellar-p2p/shared';

const envSchema = z.object({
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
  SETTLEMENT_MODE: z.enum(['MOCK', 'TESTNET']).default('MOCK'),
  TESTNET_TVND_ISSUER: z.string().default(''),
  TESTNET_ESCROW_SIGNER: z.string().default(''),
  TESTNET_REPUTATION_ORACLE: z.string().default(''),
  REPUTATION_COMMITMENT_KEY: z.string().regex(/^[0-9a-f]{64}$/i).or(z.literal('')).default(''),
  SAMPLE_DOCUMENT_KEY: z.string().regex(/^[0-9a-f]{64}$/i).or(z.literal('')).default(''),
  RECONCILE_INTERVAL_MS: z.coerce.number().int().min(0).max(3_600_000).default(15_000),
});

export interface AppConfig {
  port: number;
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
  sampleDocumentKey?: Buffer;
  reconcileIntervalMs: number;
  testnetEscrow: { contractId: string; assetIssuer: string; signerSecret: string } | null;
  testnetReputation?: { contractId: string; oracleSecret: string; commitmentKey: Buffer };
}

export function parseConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);

  if (parsed.STELLAR_NETWORK.toUpperCase() !== 'TESTNET') {
    throw new Error(
      `Unsupported STELLAR_NETWORK="${parsed.STELLAR_NETWORK}". Only TESTNET is permitted in MVP/demo environments.`
    );
  }
  const testnet = parsed.SETTLEMENT_MODE === 'TESTNET';
  if (testnet && (!StrKey.isValidContract(parsed.ESCROW_CONTRACT_ID) ||
      !StrKey.isValidEd25519PublicKey(parsed.TESTNET_TVND_ISSUER) ||
      !StrKey.isValidEd25519SecretSeed(parsed.TESTNET_ESCROW_SIGNER))) {
    throw new Error('Cần cấu hình hợp đồng, tổ chức phát hành TVND và khóa xác thực riêng cho Stellar Testnet.');
  }
  const useReputation = Boolean(parsed.TESTNET_REPUTATION_ORACLE || parsed.REPUTATION_COMMITMENT_KEY);
  if (useReputation && (!testnet || !StrKey.isValidContract(parsed.REPUTATION_CONTRACT_ID) ||
      !StrKey.isValidEd25519SecretSeed(parsed.TESTNET_REPUTATION_ORACLE) || !parsed.REPUTATION_COMMITMENT_KEY)) {
    throw new Error('Chứng thực tín nhiệm cần chế độ Testnet, ID registry, ví Oracle và khóa mã băm riêng.');
  }

  return {
    port: parsed.PORT,
    webOrigin: parsed.WEB_ORIGIN,
    databaseUrl: parsed.DATABASE_URL,
    stellarNetwork: 'TESTNET',
    stellarRpcUrl: parsed.STELLAR_RPC_URL,
    stellarHorizonUrl: parsed.STELLAR_HORIZON_URL,
    reputationContractId: parsed.REPUTATION_CONTRACT_ID || null,
    escrowContractId: parsed.ESCROW_CONTRACT_ID || null,
    assetCode: testnet ? 'TVND' : parsed.ASSET_CODE,
    assetSacId: testnet ? new Asset('TVND', parsed.TESTNET_TVND_ISSUER).contractId(Networks.TESTNET) : parsed.ASSET_SAC_ID || null,
    assetDecimals: testnet ? 7 : parsed.ASSET_DECIMALS,
    sampleDocumentKey: parsed.SAMPLE_DOCUMENT_KEY ? Buffer.from(parsed.SAMPLE_DOCUMENT_KEY, 'hex') : undefined,
    reconcileIntervalMs: parsed.RECONCILE_INTERVAL_MS,
    testnetReputation: useReputation ? {
      contractId: parsed.REPUTATION_CONTRACT_ID, oracleSecret: parsed.TESTNET_REPUTATION_ORACLE,
      commitmentKey: Buffer.from(parsed.REPUTATION_COMMITMENT_KEY, 'hex'),
    } : undefined,
    testnetEscrow: testnet ? {
      contractId: parsed.ESCROW_CONTRACT_ID,
      assetIssuer: parsed.TESTNET_TVND_ISSUER,
      signerSecret: parsed.TESTNET_ESCROW_SIGNER,
    } : null,
  };
}
