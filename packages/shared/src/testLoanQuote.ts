import { parseCalendarDate, summarizeVerifiedFinances, type FinancialEvidence } from './verifiedFinances.js';

export type TestLoanGrade = 'A' | 'B' | 'C' | 'D';

export const TEST_LOAN_TERMS = {
  A: { maximum: 10_000_000n, maxMonths: 6, annualRateBps: 1_200 },
  B: { maximum: 5_000_000n, maxMonths: 3, annualRateBps: 1_500 },
  C: { maximum: 2_000_000n, maxMonths: 3, annualRateBps: 1_800 },
  D: null,
} as const;

export const TEST_LOAN_MINIMUM = 500_000n;
const PRINCIPAL_STEP = 1_000n;
const MONTHLY_RATE_DENOMINATOR = 120_000n;

export interface TestLoanInput extends FinancialEvidence {
  grade: TestLoanGrade;
  principal: bigint;
  disbursedOn: string;
  agreedAnnualRateBps?: number;
}

function roundMoney(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

export function installmentDate(start: Date, offsetMonths: number): string {
  const date = new Date(start);
  date.setUTCMonth(start.getUTCMonth() + offsetMonths, 1);
  const monthEnd = new Date(date);
  monthEnd.setUTCMonth(date.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(start.getUTCDate(), monthEnd.getUTCDate()));
  if (date.getUTCFullYear() > 9999) throw new Error('Ngày trả nợ nằm ngoài khoảng hỗ trợ.');
  return date.toISOString().slice(0, 10);
}

function monthlyAmounts(principal: bigint, rate: bigint, months: number, paymentFactor: bigint, factorDenominator: bigint) {
  const payment = roundMoney(principal * paymentFactor, factorDenominator);
  let outstanding = principal;
  return Array.from({ length: months }, (_, index) => {
    const interest = roundMoney(outstanding * rate, MONTHLY_RATE_DENOMINATOR);
    const plannedPrincipal = payment > interest ? payment - interest : 0n;
    const principalPaid = index === months - 1 || plannedPrincipal > outstanding ? outstanding : plannedPrincipal;
    outstanding -= principalPaid;
    return { principal: principalPaid, interest, total: principalPaid + interest, outstanding };
  });
}

function monthlyFactors(annualRateBps: number, months: number) {
  const rate = BigInt(annualRateBps);
  const growth = (MONTHLY_RATE_DENOMINATOR + rate) ** BigInt(months);
  return {
    rate, paymentFactor: rate * growth,
    factorDenominator: MONTHLY_RATE_DENOMINATOR * (growth - MONTHLY_RATE_DENOMINATOR ** BigInt(months)),
  };
}

export function amortizeRemaining(principal: bigint, annualRateBps: number, months: number) {
  const { rate, paymentFactor, factorDenominator } = monthlyFactors(annualRateBps, months);
  return monthlyAmounts(principal, rate, months, paymentFactor, factorDenominator);
}

export function quoteTestLoan(input: TestLoanInput) {
  const { grade, termMonths: months } = input;
  if (input.principal < 0n) throw new Error('Số tiền vay phải từ 0 trở lên.');
  const principal = input.principal / PRINCIPAL_STEP * PRINCIPAL_STEP;
  const terms = TEST_LOAN_TERMS[grade];
  if (terms && months > terms.maxMonths) {
    throw new Error(`Hạng ${grade} dùng kỳ hạn từ 1 đến ${terms.maxMonths} tháng.`);
  }

  const data = summarizeVerifiedFinances(input);
  if (data.status !== 'READY') {
    return {
      netIncome: null, monthlyExpenses: null, existingDebt: null, remainingCash: null, maxMonthlyPayment: null,
      dtiBps: null, annualRateBps: null, estimatedLimit: null, schedule: null, principal, reason: data.reason,
    };
  }
  const { netIncome, monthlyExpenses, existingDebt, remainingCash, maxMonthlyPayment, dtiBps } = data;
  const affordability = { netIncome, monthlyExpenses, existingDebt, remainingCash, maxMonthlyPayment, dtiBps, principal };
  if (!terms) {
    return { ...affordability, annualRateBps: null, estimatedLimit: null, schedule: null, reason: 'GRADE_D' as const };
  }
  const date = parseCalendarDate(input.disbursedOn);

  const annualRateBps = input.agreedAnnualRateBps ?? terms.annualRateBps;
  if (!Number.isSafeInteger(annualRateBps) || annualRateBps <= 0) {
    throw new Error('Lãi suất đã thỏa thuận phải là số nguyên dương.');
  }
  const { rate, paymentFactor, factorDenominator } = monthlyFactors(annualRateBps, months);
  const fromPrincipal = (amount: bigint) => monthlyAmounts(amount, rate, months, paymentFactor, factorDenominator);

  const debtBasedLimit = maxMonthlyPayment * factorDenominator / paymentFactor;
  const rawLimit = debtBasedLimit < terms.maximum ? debtBasedLimit : terms.maximum;
  let limit = rawLimit / PRINCIPAL_STEP * PRINCIPAL_STEP;
  // The last payment can differ after whole-unit rounding. Keep each installment within the monthly cap.
  while (limit >= TEST_LOAN_MINIMUM && fromPrincipal(limit).some((row) => row.total > maxMonthlyPayment)) {
    limit -= PRINCIPAL_STEP;
  }
  const reference = { ...affordability, annualRateBps };
  if (limit < TEST_LOAN_MINIMUM) {
    return { ...reference, estimatedLimit: null, schedule: null, reason: 'INELIGIBLE_LIMIT' as const };
  }
  if (principal < TEST_LOAN_MINIMUM) {
    return { ...reference, estimatedLimit: limit, schedule: null, reason: 'BELOW_MINIMUM' as const };
  }
  if (principal > limit) {
    return { ...reference, estimatedLimit: limit, schedule: null, reason: 'ABOVE_LIMIT' as const };
  }

  const rows = fromPrincipal(principal).map((amounts, index) => ({
    ...amounts, dueDate: installmentDate(date, index + 1),
  }));
  if (rows.some((row) => row.total > maxMonthlyPayment)) {
    return { ...reference, estimatedLimit: limit, schedule: null, reason: 'INSTALLMENT_OVER_CAP' as const };
  }
  const totalInterest = rows.reduce((sum, row) => sum + row.interest, 0n);
  return {
    ...reference, estimatedLimit: limit, reason: null,
    schedule: { rows, totalInterest, totalRepayable: principal + totalInterest },
  };
}
