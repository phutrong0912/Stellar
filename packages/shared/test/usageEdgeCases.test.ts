import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessTestCredit,
  prepaymentPrincipal,
  quoteTestLoan,
  simulatePrepayment,
  testCreditSamples,
  type PrepaymentSchedule,
} from '../src/index.js';

const baseVerifiedSample = testCreditSamples[1]!.evidence; // Salaried 100% verified Fintech case

test('assessTestCredit blocks INELIGIBLE when consent withdrawn, KYC failed, or fraud detected', () => {
  for (const override of [
    { consentActive: false },
    { kycPassed: false },
    { fraudDetected: true },
  ]) {
    const res = assessTestCredit({ ...baseVerifiedSample, ...override });
    assert.equal(res.status, 'INELIGIBLE');
    assert.equal(res.reason, 'MANDATORY_CHECK');
    assert.equal(res.score, null);
    assert.equal(res.grade, null);
  }
});

test('assessTestCredit enforces 80% / 90% / 100% income verification boundaries', () => {
  const below = assessTestCredit({ ...baseVerifiedSample, verifiedIncomeBps: 7_999 });
  assert.equal(below.status, 'NEED_MORE_DATA');
  assert.equal(below.reason, 'INCOME_RATIO_BELOW_MINIMUM');
  assert.equal(below.score, null);
  assert.equal(below.grade, null);

  const at80 = assessTestCredit({ ...baseVerifiedSample, verifiedIncomeBps: 8_000 });
  assert.equal(at80.status, 'SCORED');
  assert.equal(at80.components?.incomeVerification, 5);

  const at90 = assessTestCredit({ ...baseVerifiedSample, verifiedIncomeBps: 9_000 });
  assert.equal(at90.status, 'SCORED');
  assert.equal(at90.components?.incomeVerification, 8);

  const at100 = assessTestCredit({ ...baseVerifiedSample, verifiedIncomeBps: 10_000 });
  assert.equal(at100.status, 'SCORED');
  assert.equal(at100.components?.incomeVerification, 10);
});

test('assessTestCredit applies day 30 vs day 31 overdue recovery boundaries', () => {
  const day30 = assessTestCredit({ ...baseVerifiedSample, overdueDays: 30 });
  assert.equal(day30.status, 'SCORED');
  assert.equal(day30.components?.debtStatus, 0);
  assert.equal(day30.components?.overdueRecovery, 2);

  const day31 = assessTestCredit({ ...baseVerifiedSample, overdueDays: 31 });
  assert.equal(day31.status, 'SCORED');
  assert.equal(day31.components?.debtStatus, 0);
  assert.equal(day31.components?.overdueRecovery, 0);
});

test('quoteTestLoan blocks grade D, out-of-range terms, negative cashflow, and fewer than 3 verified months', () => {
  const gradeD = quoteTestLoan({
    ...baseVerifiedSample,
    grade: 'D',
    principal: 1_000_000n,
    disbursedOn: '2026-12-01',
  });
  assert.equal(gradeD.reason, 'GRADE_D');
  assert.equal(gradeD.estimatedLimit, null);
  assert.equal(gradeD.schedule, null);

  assert.throws(
    () => quoteTestLoan({
      ...baseVerifiedSample,
      grade: 'B',
      termMonths: 4,
      principal: 1_000_000n,
      disbursedOn: '2026-12-01',
    }),
    /Hạng B dùng kỳ hạn từ 1 đến 3 tháng/,
  );

  assert.throws(
    () => quoteTestLoan({
      ...baseVerifiedSample,
      grade: 'C',
      termMonths: 4,
      principal: 1_000_000n,
      disbursedOn: '2026-12-01',
    }),
    /Hạng C dùng kỳ hạn từ 1 đến 3 tháng/,
  );

  const negativeCash = quoteTestLoan({
    ...baseVerifiedSample,
    months: baseVerifiedSample.months.map((m) => ({ ...m, netIncome: 4_000_000n, expenses: 5_000_000n })),
    grade: 'A',
    principal: 1_000_000n,
    disbursedOn: '2026-12-01',
  });
  assert.equal(negativeCash.estimatedLimit, null);
  assert.equal(negativeCash.schedule, null);

  const onlyTwoMonths = quoteTestLoan({
    ...baseVerifiedSample,
    months: baseVerifiedSample.months.slice(0, 2),
    grade: 'A',
    principal: 1_000_000n,
    disbursedOn: '2026-12-01',
  });
  assert.equal(onlyTwoMonths.estimatedLimit, null);
  assert.equal(onlyTwoMonths.schedule, null);
});

test('simulatePrepayment rejects invalid inputs, avoids double-accruing same-day interest, and supports full early payoff', () => {
  const schedule: PrepaymentSchedule = {
    annualRateBps: 1_200,
    asOf: '2026-12-01',
    accruedThrough: '2026-12-01',
    carriedInterest: 0,
    installments: [
      { number: 1, dueDate: '2027-01-01', principal: 990_066, interest: 30_000, paidPrincipal: 0, paidInterest: 0 },
      { number: 2, dueDate: '2027-02-01', principal: 999_967, interest: 20_099, paidPrincipal: 0, paidInterest: 0 },
      { number: 3, dueDate: '2027-03-01', principal: 1_009_967, interest: 10_100, paidPrincipal: 0, paidInterest: 0 },
    ],
  };

  assert.throws(() => simulatePrepayment(schedule, '2026-11-30', 100_000), /Ngày trả thêm/);
  assert.throws(() => simulatePrepayment(schedule, '2026-12-10', 0), /lớn hơn 0/);
  assert.throws(() => simulatePrepayment(schedule, '2026-12-10', -50_000), /lớn hơn 0/);
  assert.throws(() => simulatePrepayment(schedule, '2026-12-10', 100.5), /nguyên/);

  const first = simulatePrepayment(schedule, '2026-12-15', 300_000);
  assert.ok(first.payment.allocation.accruedInterest > 0);
  const secondSameDay = simulatePrepayment(first.schedule, '2026-12-15', 200_000);
  assert.equal(secondSameDay.payment.allocation.accruedInterest, 0);

  const remaining = prepaymentPrincipal(secondSameDay.schedule.installments);
  const payoff = simulatePrepayment(secondSameDay.schedule, '2026-12-15', remaining);
  assert.equal(prepaymentPrincipal(payoff.schedule.installments), 0);
});
