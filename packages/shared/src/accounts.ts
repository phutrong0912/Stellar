export const publicAccountRoles = ['BORROWER', 'LENDER'] as const;
export type PublicAccountRole = typeof publicAccountRoles[number];
export type AccountRole = PublicAccountRole | 'REVIEWER';

export interface Account {
  id: string;
  username: string;
  role: AccountRole;
}
