import type { CreditEvidence } from './testCreditAssessment.js';

export const sampleSalary: CreditEvidence = {
  segment: 'SALARIED', assessedOn: '2026-12-07', termMonths: 3,
  months: ['2026-09', '2026-10', '2026-11'].map((month) => ({
    month, verified: true, netIncome: 10_000_000n, expenses: 5_000_000n, incomeActivity: true,
  })),
  debtsByPeriod: [1_000_000n, 1_000_000n, 1_000_000n],
  verifiedIncomeBps: 10_000, criticalEvidenceComplete: true, kycPassed: true,
  consentActive: true, fraudDetected: false, debtVerification: 'FULL', overdueDays: 0,
  recurringPayments: { status: 'KNOWN', onTime: 10, due: 10 },
  loanPayments: { status: 'KNOWN', onTime: 10, due: 10 },
  operatingMonths: 18, identityAndProfessionVerified: true, documents: 'COMPLETE', consistency: 'MATCH',
};
const salaryWithLatePayment: CreditEvidence = {
  ...sampleSalary, overdueDays: 7, loanPayments: { status: 'KNOWN', onTime: 10, due: 11 },
};
export const sampleFreelance: CreditEvidence = {
  ...sampleSalary, segment: 'FREELANCER', operatingMonths: 10, debtsByPeriod: [0n, 0n, 0n],
  months: sampleSalary.months.map((entry, index) => ({
    ...entry, netIncome: 7_500_000n + 500_000n * BigInt(index), expenses: 4_000_000n,
  })),
  loanPayments: { status: 'NONE' }, recurringPayments: { status: 'KNOWN', onTime: 9, due: 10 },
};

export const testCreditSamples: { title: string; evidence: CreditEvidence }[] = [
  { title: 'Người hưởng lương — chờ tỷ lệ xác minh', evidence: { ...sampleSalary, verifiedIncomeBps: null } },
  { title: 'Người hưởng lương — ca Fintech đã xác minh 100%', evidence: sampleSalary },
  { title: 'Người hưởng lương — ca quá hạn', evidence: salaryWithLatePayment },
  { title: 'Người hưởng lương — ca đã trả bù', evidence: { ...salaryWithLatePayment, overdueDays: 0 } },
  { title: 'Freelancer — ca chưa từng vay', evidence: sampleFreelance },
];
