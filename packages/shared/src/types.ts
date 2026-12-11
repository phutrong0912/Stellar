/**
 * Các kiểu dữ liệu chuẩn dùng chung giữa API, Web và Smart Contract.
 * Mọi giá trị tiền tệ đều biểu diễn bằng chuỗi số nguyên theo đơn vị nhỏ nhất (không dùng float).
 */

export type StellarNetwork = 'TESTNET';

export type UserRole = 'BORROWER' | 'LENDER' | 'REVIEWER' | 'OPERATOR';

export type LoanStatus =
  | 'OPEN'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FUNDED'
  | 'ACTIVE'
  | 'REFUNDED'
  | 'LATE'
  | 'DEFAULTED'
  | 'SETTLED';

export type ReputationBand = 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD';

export type ScoringOutcome =
  | 'ELIGIBLE'
  | 'INSUFFICIENT_EVIDENCE'
  | 'POLICY_MISSING'
  | 'REJECTED';

export interface HealthResponse {
  status: 'ok';
  network: StellarNetwork;
  timestamp: string;
}

export interface ReadyResponse {
  status: 'ready' | 'degraded';
  network: StellarNetwork;
  checks: {
    database: {
      ok: boolean;
      error?: string;
    };
    stellarRpc: {
      ok: boolean;
      passphrase?: string;
      latestLedger?: number;
      error?: string;
    };
  };
  timestamp: string;
}

export interface StellarConfigResponse {
  network: StellarNetwork;
  rpcUrl: string;
  horizonUrl: string;
  reputationContractId: string | null;
  escrowContractId: string | null;
  settlementMode: 'MOCK' | 'TESTNET';
  assetCode: string;
  assetSacId: string | null;
  assetIssuer?: string;
  decimals: number;
}
