import type { TestLoanGrade } from './testLoanQuote.js';
import { summarizeVerifiedFinances, type FinancialEvidence } from './verifiedFinances.js';

export type PaymentHistory =
  | { status: 'NONE' | 'MISSING' }
  | { status: 'KNOWN'; onTime: number; due: number };

export interface CreditEvidence extends FinancialEvidence {
  segment: 'SALARIED' | 'HOUSEHOLD_BUSINESS' | 'FREELANCER';
  /** Externally supplied verification result. No source-income ratio is inferred by this policy. */
  verifiedIncomeBps: number | null;
  criticalEvidenceComplete: boolean;
  kycPassed: boolean | null;
  consentActive: boolean;
  fraudDetected: boolean;
  debtVerification: 'FULL' | 'ALTERNATIVE' | 'INCOMPLETE';
  overdueDays: number;
  recurringPayments: PaymentHistory;
  loanPayments: PaymentHistory;
  operatingMonths: number | null;
  identityAndProfessionVerified: boolean;
  documents: 'COMPLETE' | 'MINOR_GAPS' | 'INVALID';
  consistency: 'MATCH' | 'EXPLAINED' | 'MISMATCH';
}

function activityPoints(active: number, count: number, maximum: number, intermediate: number) {
  return active === count ? maximum : active * 3 >= count * 2 ? intermediate : 0;
}

export function historyPoints(history: PaymentHistory): number | null {
  if (history.status !== 'KNOWN') return history.status === 'NONE' ? 5 : null;
  if (!Number.isSafeInteger(history.due) || !Number.isSafeInteger(history.onTime) ||
      history.due <= 0 || history.onTime < 0 || history.onTime > history.due) {
    throw new Error('Số kỳ thanh toán không hợp lệ.');
  }
  return Number(BigInt(history.onTime) * 10n / BigInt(history.due));
}

export function overdueRecoveryPoints(overdueDays: number, history: PaymentHistory): number | null {
  if (overdueDays > 0) return overdueDays <= 30 ? 2 : 0;
  if (history.status === 'MISSING') return null;
  return history.status === 'NONE' ? 2 : 5;
}

export function incomeVerificationPoints(ratioBps: number | null): number | null {
  if (ratioBps === null || ratioBps < 8_000) return null;
  return ratioBps === 10_000 ? 10 : ratioBps >= 9_000 ? 8 : 5;
}

export function assessTestCredit(input: CreditEvidence) {
  if (!input.consentActive || input.kycPassed === false || input.fraudDetected) {
    return { status: 'INELIGIBLE', reason: 'MANDATORY_CHECK', score: null, grade: null, components: null } as const;
  }

  const data = summarizeVerifiedFinances(input);
  if (data.status !== 'READY') {
    return { status: 'NEED_MORE_DATA', reason: data.reason, score: null, grade: null, components: null } as const;
  }
  const { kycPassed, criticalEvidenceComplete, verifiedIncomeBps, overdueDays, debtVerification, operatingMonths } = input;
  if (verifiedIncomeBps !== null && (!Number.isInteger(verifiedIncomeBps) || verifiedIncomeBps < 0 || verifiedIncomeBps > 10_000)) {
    throw new Error('Tỷ lệ xác minh phải từ 0% đến 100%.');
  }
  if (!Number.isSafeInteger(overdueDays) || overdueDays < 0 ||
      (operatingMonths !== null && (!Number.isSafeInteger(operatingMonths) || operatingMonths < 0))) {
    throw new Error('Số ngày quá hạn hoặc số tháng hoạt động không hợp lệ.');
  }

  const stabilityRules = [[95n, 10], [90n, 9], [80n, 8], [70n, 7], [60n, 5], [50n, 3]] as const;
  const stability = data.medianIncomeTwice > 0n
    ? stabilityRules.find(([ratio]) => 200n * data.lowestNetIncome >= ratio * data.medianIncomeTwice)?.[1] ?? 0
    : 0;
  const debt = data.existingDebt * 100n;
  const income = data.netIncome;
  const dti = income <= 0n ? 0 : debt < 20n * income ? 15 : debt <= 30n * income ? 12
    : debt <= 40n * income ? 9 : debt <= 50n * income ? 5 : 0;
  const cash = data.remainingCash * 100n;
  const cashFlow = data.remainingCash <= 0n ? 0 : cash >= 20n * income ? 5 : cash >= 10n * income ? 3 : 1;
  const recurring = historyPoints(input.recurringPayments);
  const loan = historyPoints(input.loanPayments);
  const count = data.months.length;
  const components = {
    incomeVerification: incomeVerificationPoints(verifiedIncomeBps),
    positiveIncome: activityPoints(data.months.filter((month) => month.netIncome > 0n).length, count, 10, 5),
    incomeStability: stability,
    debtRatio: dti,
    debtStatus: overdueDays > 0 ? 0 : debtVerification === 'FULL' ? 5 : debtVerification === 'ALTERNATIVE' ? 2 : null,
    cashFlow,
    recurringPayments: recurring,
    loanPayments: loan,
    overdueRecovery: overdueRecoveryPoints(overdueDays, input.loanPayments),
    tenure: operatingMonths === null ? 0 : operatingMonths > 24 ? 5 : operatingMonths >= 12 ? 4 : operatingMonths >= 6 ? 3 : 2,
    continuity: activityPoints(data.months.filter((month) => month.incomeActivity).length, count, 5, 3),
    identityAndProfession: input.identityAndProfessionVerified ? 3 : 0,
    documents: { COMPLETE: 4, MINOR_GAPS: 2, INVALID: 0 }[input.documents],
    consistency: { MATCH: 3, EXPLAINED: 1, MISMATCH: 0 }[input.consistency],
  };
  if (kycPassed === null || !criticalEvidenceComplete || verifiedIncomeBps === null || verifiedIncomeBps < 8_000 ||
      debtVerification === 'INCOMPLETE' || recurring === null || loan === null) {
    const reason = verifiedIncomeBps === null ? 'INCOME_RATIO_PENDING' : verifiedIncomeBps < 8_000
      ? 'INCOME_RATIO_BELOW_MINIMUM' : 'CRITICAL_EVIDENCE';
    return { status: 'NEED_MORE_DATA', reason, score: null, grade: null, components } as const;
  }

  const score = Object.values(components).reduce<number>((sum, points) => sum + (points ?? 0), 0);
  const grade: TestLoanGrade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
  return { status: 'SCORED', reason: null, score, grade, components } as const;
}
