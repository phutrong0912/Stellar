export const publicAccountRoles = ['BORROWER', 'LENDER'] as const;
export type PublicAccountRole = typeof publicAccountRoles[number];
export type AccountRole = PublicAccountRole | 'REVIEWER' | 'RISK_MANAGER';

export interface Account {
  id: string;
  username: string;
  role: AccountRole;
  walletAddress: string | null;
}

export const STELLAR_TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
