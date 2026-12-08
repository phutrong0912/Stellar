import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quoteTestLoan, type TestLoanInput } from '../src/testLoanQuote.js';

const salary: TestLoanInput = {
  grade: 'A', monthlyNetIncome: [10_000_000n, 10_000_000n, 10_000_000n],
  monthlyExpenses: 5_000_000n, monthlyExistingDebt: 1_000_000n,
  principal: 3_000_000n, months: 3, disbursedOn: '2026-12-07',
};

test('matches the Fintech salary example on affordability, interest and every installment', () => {
  const result = quoteTestLoan(salary);
  assert.equal(result.reason, null);
  assert.equal(result.netIncome, 10_000_000n);
  assert.equal(result.remainingCash, 4_000_000n);
  assert.equal(result.dtiBps, 1_000n);
  assert.equal(result.maxMonthlyPayment, 2_800_000n);
  assert.equal(result.estimatedLimit, 8_234_758n);
  assert.equal(result.schedule?.totalRepayable, 3_060_199n);
  assert.equal(result.schedule?.totalInterest, 60_199n);
  assert.deepEqual(result.schedule?.rows, [
    { dueDate: '2027-01-07', principal: 990_066n, interest: 30_000n, total: 1_020_066n, outstanding: 2_009_934n },
    { dueDate: '2027-02-07', principal: 999_967n, interest: 20_099n, total: 1_020_066n, outstanding: 1_009_967n },
    { dueDate: '2027-03-07', principal: 1_009_967n, interest: 10_100n, total: 1_020_067n, outstanding: 0n },
  ]);
});

test('applies the same affordability rule to the business and freelance examples', () => {
  const business = quoteTestLoan({
    ...salary, monthlyNetIncome: Array<bigint>(3).fill(8_500_000n), monthlyExpenses: 3_000_000n,
  });
  assert.equal(business.maxMonthlyPayment, 2_550_000n);

  const freelance = quoteTestLoan({
    ...salary, monthlyNetIncome: Array<bigint>(3).fill(8_000_000n),
    monthlyExpenses: 4_000_000n, monthlyExistingDebt: 0n,
  });
  assert.equal(freelance.maxMonthlyPayment, 2_400_000n);

  const highDebt = quoteTestLoan({ ...salary, monthlyExpenses: 0n, monthlyExistingDebt: 4_000_000n });
  assert.equal(highDebt.maxMonthlyPayment, 1_000_000n);
});

test('uses the lower of mean and median, and rejects incomplete or invalid financial inputs', () => {
  const outlier = quoteTestLoan({ ...salary, monthlyNetIncome: [10_000_000n, 10_000_000n, 100_000_000n] });
  assert.equal(outlier.netIncome, 10_000_000n);
  const evenMonths = quoteTestLoan({ ...salary, monthlyNetIncome: [2_000_000n, 4_000_000n, 6_000_000n, 8_000_003n] });
  assert.equal(evenMonths.netIncome, 5_000_000n);
  const lowOutlier = quoteTestLoan({ ...salary, monthlyNetIncome: [1_000_000n, 10_000_000n, 10_000_000n] });
  assert.equal(lowOutlier.netIncome, 7_000_000n);
  assert.throws(() => quoteTestLoan({ ...salary, monthlyNetIncome: [8_000_000n] }), /3 đến 6/);
  assert.throws(() => quoteTestLoan({ ...salary, monthlyExpenses: -1n }), /từ 0/);
  assert.throws(() => quoteTestLoan({ ...salary, disbursedOn: '2027-02-29' }), /không hợp lệ/);
});

test('enforces each test grade rate, amount range and term in the simulation', () => {
  const availableIncome = { ...salary, monthlyNetIncome: Array<bigint>(3).fill(100_000_000n) };
  assert.equal(quoteTestLoan(availableIncome).estimatedLimit, 10_000_000n);
  const gradeB = quoteTestLoan({ ...availableIncome, grade: 'B' });
  assert.equal(gradeB.estimatedLimit, 5_000_000n);
  assert.equal(gradeB.annualRateBps, 1_500);
  const gradeC = quoteTestLoan({ ...availableIncome, grade: 'C' });
  assert.equal(gradeC.estimatedLimit, 2_000_000n);
  assert.equal(gradeC.annualRateBps, 1_800);
  assert.equal(gradeC.reason, 'ABOVE_LIMIT');
  assert.equal(quoteTestLoan({ ...salary, grade: 'D' }).estimatedLimit, null);
  assert.equal(quoteTestLoan({ ...salary, principal: 499_999n }).reason, 'BELOW_MINIMUM');
  assert.throws(() => quoteTestLoan({ ...salary, grade: 'B', months: 4 }), /1 đến 3/);
});

test('returns no proposal when cash flow or affordability cannot support the minimum', () => {
  const noCash = quoteTestLoan({
    ...salary, monthlyNetIncome: [6_000_000n, 6_000_000n, 6_000_000n],
    monthlyExpenses: 4_000_000n, monthlyExistingDebt: 3_000_000n,
  });
  assert.equal(noCash.remainingCash, -1_000_000n);
  assert.equal(noCash.maxMonthlyPayment, 0n);
  assert.equal(noCash.reason, 'NO_AMOUNT_IN_RANGE');

  const lowCap = quoteTestLoan({ ...salary, monthlyExpenses: 0n, monthlyExistingDebt: 4_900_000n });
  assert.equal(lowCap.maxMonthlyPayment, 100_000n);
  assert.equal(lowCap.estimatedLimit, null);
  assert.equal(quoteTestLoan({ ...salary, monthlyNetIncome: [0n, 0n, 0n] }).dtiBps, null);
});

test('keeps the original due day after short months, including a leap February', () => {
  const result = quoteTestLoan({ ...salary, disbursedOn: '2028-01-31' });
  assert.deepEqual(result.schedule?.rows.map((row) => row.dueDate), ['2028-02-29', '2028-03-31', '2028-04-30']);
  const limit = result.estimatedLimit!;
  const atLimit = quoteTestLoan({ ...salary, principal: limit });
  assert.ok(atLimit.schedule?.rows.every((row) => row.total <= atLimit.maxMonthlyPayment));
  assert.equal(quoteTestLoan({ ...salary, principal: limit + 1n }).reason, 'ABOVE_LIMIT');
});
