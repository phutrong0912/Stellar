import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quoteTestLoan, type TestLoanInput } from '../src/testLoanQuote.js';
import { assessTestCredit, type CreditEvidence } from '../src/testCreditAssessment.js';
import { summarizeVerifiedFinances } from '../src/verifiedFinances.js';
import { prepaymentPrincipal, simulatePrepayment, type PrepaymentSchedule } from '../src/samplePrepayment.js';

const history = (income: bigint[], expenses: bigint | bigint[]) => income.map((netIncome, index) => ({
  month: `2026-${String(12 - income.length + index).padStart(2, '0')}`,
  verified: true, netIncome, expenses: typeof expenses === 'bigint' ? expenses : expenses[index]!,
  incomeActivity: netIncome > 0n,
}));
const salaryMonths = history([10_000_000n, 10_000_000n, 10_000_000n], 5_000_000n);
const salary: TestLoanInput = {
  grade: 'A', months: salaryMonths, debtsByPeriod: [1_000_000n, 1_000_000n, 1_000_000n],
  principal: 3_000_000n, termMonths: 3, assessedOn: '2026-12-07', disbursedOn: '2026-12-07',
};
const salaryCredit: CreditEvidence = {
  ...salary, segment: 'SALARIED', verifiedIncomeBps: 10_000, criticalEvidenceComplete: true,
  kycPassed: true, consentActive: true, fraudDetected: false, debtVerification: 'FULL',
  overdueDays: 0, recurringPayments: { status: 'KNOWN', onTime: 10, due: 10 },
  loanPayments: { status: 'KNOWN', onTime: 10, due: 10 }, operatingMonths: 18,
  identityAndProfessionVerified: true, documents: 'COMPLETE', consistency: 'MATCH',
};

test('matches the Fintech partial prepayment example and preserves dates and original schedule', () => {
  const quote = quoteTestLoan(salary);
  const original: PrepaymentSchedule = {
    annualRateBps: 1200, asOf: '2027-01-07', accruedThrough: '2027-01-07', carriedInterest: 0,
    installments: quote.schedule!.rows.map((row, index) => ({
      number: index + 1, dueDate: row.dueDate, principal: Number(row.principal), interest: Number(row.interest),
      paidPrincipal: index === 0 ? Number(row.principal) : 0, paidInterest: index === 0 ? Number(row.interest) : 0,
    })),
  };
  const before = structuredClone(original);
  const result = simulatePrepayment(original, '2027-01-22', 500_000);
  assert.equal(result.payment.allocation.accruedInterest, 9_912);
  assert.equal(result.payment.allocation.prepaidPrincipal, 490_088);
  assert.equal(prepaymentPrincipal(result.schedule.installments), 1_519_846);
  assert.equal(result.schedule.annualRateBps, 1200);
  assert.deepEqual(result.schedule.installments.map((row) => row.dueDate), original.installments.map((row) => row.dueDate));
  assert.deepEqual(result.schedule.installments[0], original.installments[0]);
  assert.deepEqual(original, before);

  const tiny = simulatePrepayment(original, '2027-01-22', 1_000);
  const sameDay = simulatePrepayment(tiny.schedule, '2027-01-22', 9_000);
  assert.equal(sameDay.payment.allocation.accruedInterest, 8_912);
  assert.equal(sameDay.payment.allocation.prepaidPrincipal, 88);
  assert.throws(() => simulatePrepayment(sameDay.schedule, '2027-01-21', 100), /Ngày trả thêm/);
});

test('pays overdue interest and principal before current obligations and early principal', () => {
  const original: PrepaymentSchedule = {
    annualRateBps: 1200, asOf: '2026-12-07', accruedThrough: '2026-12-07', carriedInterest: 0,
    installments: [1, 2, 3].map((number) => ({
      number, dueDate: `2027-0${number}-07`, principal: 100_000, interest: number * 1_000, paidPrincipal: 0, paidInterest: 0,
    })),
  };
  const partial = simulatePrepayment(original, '2027-02-07', 100_500);
  assert.deepEqual(partial.payment.allocation, {
    overdueInterest: 1000, overduePrincipal: 99500, dueInterest: 0, accruedInterest: 0, duePrincipal: 0, prepaidPrincipal: 0,
  });
  const rest = simulatePrepayment(partial.schedule, '2027-02-07', 109_500);
  assert.deepEqual(rest.payment.allocation, {
    overdueInterest: 0, overduePrincipal: 500, dueInterest: 2000, accruedInterest: 0, duePrincipal: 100000, prepaidPrincipal: 7000,
  });
  assert.equal(prepaymentPrincipal(rest.schedule.installments), 93000);
  assert.throws(() => simulatePrepayment(original, '2027-02-07', 1_000_000), /vượt tổng/);
});

test('matches the Fintech salary example and rounds down only the limit and requested principal', () => {
  const result = quoteTestLoan(salary);
  assert.equal(result.reason, null);
  assert.equal(result.netIncome, 10_000_000n);
  assert.equal(result.remainingCash, 4_000_000n);
  assert.equal(result.dtiBps, 1_000n);
  assert.equal(result.maxMonthlyPayment, 2_800_000n);
  assert.equal(result.estimatedLimit, 8_234_000n);
  assert.equal(result.schedule?.totalRepayable, 3_060_199n);
  assert.equal(result.schedule?.totalInterest, 60_199n);
  assert.deepEqual(result.schedule?.rows, [
    { dueDate: '2027-01-07', principal: 990_066n, interest: 30_000n, total: 1_020_066n, outstanding: 2_009_934n },
    { dueDate: '2027-02-07', principal: 999_967n, interest: 20_099n, total: 1_020_066n, outstanding: 1_009_967n },
    { dueDate: '2027-03-07', principal: 1_009_967n, interest: 10_100n, total: 1_020_067n, outstanding: 0n },
  ]);
  assert.equal(quoteTestLoan({ ...salary, principal: 3_000_999n }).principal, 3_000_000n);
});

test('uses the lower income, higher expenses, and highest debt payment within the chosen term', () => {
  const result = quoteTestLoan({
    ...salary, months: history([8_000_000n, 10_000_000n, 15_000_000n], [4_000_000n, 5_000_000n, 7_000_000n]),
    debtsByPeriod: [1_000_000n, 1_500_000n, 2_000_000n, 9_000_000n],
  });
  assert.equal(result.netIncome, 10_000_000n);
  assert.equal(result.monthlyExpenses, 5_333_334n);
  assert.equal(result.existingDebt, 2_000_000n);
  assert.equal(result.maxMonthlyPayment, 1_866_666n);
  assert.equal(quoteTestLoan({ ...salary, months: history([1_000_000n, 10_000_000n, 10_000_000n], 1n) }).netIncome, 7_000_000n);
});

test('uses all recent contiguous verified closed months, capped at six', () => {
  const data = { ...salary, months: history([99n, 100n, 200n, 300n, 400n, 500n, 600n], 0n) };
  const withCurrent = { ...data, months: [...data.months, { month: '2026-12', verified: true, netIncome: 1n, expenses: 0n, incomeActivity: true }] };
  const selected = summarizeVerifiedFinances(withCurrent);
  assert.equal(selected.status, 'READY');
  if (selected.status !== 'READY') return;
  assert.deepEqual(selected.months.map((month) => month.month), ['2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06']);
  for (const n of [4, 5]) {
    const partial = summarizeVerifiedFinances({ ...withCurrent, months: data.months.slice(-n) });
    assert.equal(partial.status === 'READY' ? partial.months.length : 0, n);
  }
  const gap = { ...data, months: data.months.map((m) => m.month === '2026-09' ? { ...m, verified: false } : m) };
  assert.equal(quoteTestLoan(gap).reason, 'INCOME_WINDOW');
  assert.equal(quoteTestLoan({ ...salary, debtsByPeriod: [0n, null, 0n] }).reason, 'DEBT_SCHEDULE');
});

test('keeps the Fintech business and freelancer monthly payment examples', () => {
  assert.equal(quoteTestLoan({
    ...salary, months: history([8_500_000n, 8_500_000n, 8_500_000n], 3_000_000n),
  }).maxMonthlyPayment, 2_550_000n);
  assert.equal(quoteTestLoan({
    ...salary, months: history([7_500_000n, 8_000_000n, 8_500_000n], 4_000_000n), debtsByPeriod: [0n, 0n, 0n],
  }).maxMonthlyPayment, 2_400_000n);
  assert.equal(quoteTestLoan({
    ...salary, months: history([10_000_000n, 10_000_000n, 10_000_000n], 0n), debtsByPeriod: [4_000_000n, 4_000_000n, 4_000_000n],
  }).maxMonthlyPayment, 1_000_000n);
});

test('enforces grade bounds and stops below the minimum after rounding', () => {
  const high = { ...salary, months: history([100_000_000n, 100_000_000n, 100_000_000n], 0n) };
  assert.equal(quoteTestLoan(high).estimatedLimit, 10_000_000n);
  const gradeB = quoteTestLoan({ ...high, grade: 'B' });
  assert.equal(gradeB.estimatedLimit, 5_000_000n);
  assert.equal(gradeB.annualRateBps, 1_500);
  const gradeC = quoteTestLoan({ ...high, grade: 'C' });
  assert.equal(gradeC.estimatedLimit, 2_000_000n);
  assert.equal(gradeC.annualRateBps, 1_800);
  assert.equal(gradeC.reason, 'ABOVE_LIMIT');
  assert.equal(quoteTestLoan({ ...salary, grade: 'D' }).estimatedLimit, null);
  assert.equal(quoteTestLoan({ ...salary, principal: 499_999n }).reason, 'BELOW_MINIMUM');
  assert.throws(() => quoteTestLoan({ ...salary, grade: 'B', termMonths: 4 }), /1 đến 3/);
  assert.throws(() => quoteTestLoan({ ...salary, disbursedOn: '2027-02-29' }), /không hợp lệ/);
  const noCash = quoteTestLoan({
    ...salary, months: history([6_000_000n, 6_000_000n, 6_000_000n], 4_000_000n),
    debtsByPeriod: [3_000_000n, 3_000_000n, 3_000_000n],
  });
  assert.equal(noCash.remainingCash, -1_000_000n);
  assert.equal(noCash.reason, 'INELIGIBLE_LIMIT');
  const belowMinimum = quoteTestLoan({ ...salary, termMonths: 1, debtsByPeriod: [4_500_000n] });
  assert.equal(belowMinimum.maxMonthlyPayment, 350_000n);
  assert.equal(belowMinimum.estimatedLimit, null);
});

test('preserves calendar due days and keeps the final payment within the cap', () => {
  const result = quoteTestLoan({ ...salary, disbursedOn: '2028-01-31' });
  assert.deepEqual(result.schedule?.rows.map((row) => row.dueDate), ['2028-02-29', '2028-03-31', '2028-04-30']);
  const limit = result.estimatedLimit!;
  const atLimit = quoteTestLoan({ ...salary, principal: limit });
  assert.ok(atLimit.schedule?.rows.every((row) => row.total <= atLimit.maxMonthlyPayment!));
  assert.equal(quoteTestLoan({ ...salary, principal: limit + 1_000n }).reason, 'ABOVE_LIMIT');
});

test('recomputes the Fintech 99, 90, and 98 scores from payment events', () => {
  const late: CreditEvidence = { ...salaryCredit, overdueDays: 7, loanPayments: { status: 'KNOWN', onTime: 10, due: 11 } };
  assert.deepEqual([salaryCredit, late, { ...late, overdueDays: 0 }].map((evidence) => assessTestCredit(evidence).score), [99, 90, 98]);
  assert.equal(assessTestCredit(salaryCredit).grade, 'A');
});

test('scores the freelancer with neutral loan history and avoids inventing missing evidence', () => {
  const freelance: CreditEvidence = {
    ...salaryCredit, segment: 'FREELANCER', months: history([7_500_000n, 8_000_000n, 8_500_000n], 4_000_000n),
    debtsByPeriod: [0n, 0n, 0n], operatingMonths: 10,
    loanPayments: { status: 'NONE' }, recurringPayments: { status: 'KNOWN', onTime: 9, due: 10 },
  };
  const score = assessTestCredit(freelance);
  assert.equal(score.score, 88);
  assert.equal(score.components?.incomeStability, 9);
  assert.equal(score.components?.loanPayments, 5);
  assert.equal(score.components?.overdueRecovery, 2);
  assert.equal(assessTestCredit({ ...freelance, loanPayments: { status: 'MISSING' } }).score, null);
  assert.equal(assessTestCredit({ ...freelance, recurringPayments: { status: 'NONE' } }).components?.recurringPayments, 5);
});

test('blocks total score while source verification or mandatory evidence is missing', () => {
  const pending = assessTestCredit({ ...salaryCredit, verifiedIncomeBps: null });
  assert.equal(pending.reason, 'INCOME_RATIO_PENDING');
  assert.equal(pending.score, null);
  assert.equal(pending.grade, null);
  assert.equal(pending.components?.incomeStability, 10);
  assert.equal(assessTestCredit({ ...salaryCredit, verifiedIncomeBps: 7_999 }).score, null);
  assert.equal(assessTestCredit({ ...salaryCredit, verifiedIncomeBps: 8_000 }).components?.incomeVerification, 5);
  assert.equal(assessTestCredit({ ...salaryCredit, verifiedIncomeBps: 9_000 }).components?.incomeVerification, 8);
  assert.equal(assessTestCredit({ ...salaryCredit, debtVerification: 'ALTERNATIVE' }).components?.debtStatus, 2);
  assert.equal(assessTestCredit({ ...salaryCredit, criticalEvidenceComplete: false }).grade, null);
  assert.equal(assessTestCredit({ ...salaryCredit, fraudDetected: true }).status, 'INELIGIBLE');
});

test('scores the same debt ratio boundaries for all three borrower segments', () => {
  for (const segment of ['SALARIED', 'HOUSEHOLD_BUSINESS', 'FREELANCER'] as const) {
    const points = [1_999_999n, 2_000_000n, 3_000_001n, 4_000_001n, 5_000_001n].map((debt) =>
      assessTestCredit({ ...salaryCredit, segment, debtsByPeriod: [debt, debt, debt] }).components?.debtRatio,
    );
    assert.deepEqual(points, [15, 12, 9, 5, 0]);
  }
});
