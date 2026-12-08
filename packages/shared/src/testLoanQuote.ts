export type TestLoanGrade = 'A' | 'B' | 'C' | 'D';

export const TEST_LOAN_TERMS = {
  A: { maximum: 10_000_000n, maxMonths: 6, annualRateBps: 1_200 },
  B: { maximum: 5_000_000n, maxMonths: 3, annualRateBps: 1_500 },
  C: { maximum: 2_000_000n, maxMonths: 3, annualRateBps: 1_800 },
  D: null,
} as const;

export const TEST_LOAN_MINIMUM = 500_000n;
const MONTHLY_RATE_DENOMINATOR = 120_000n;

export interface TestLoanInput {
  grade: TestLoanGrade;
  /** Net monthly income for 3–6 already selected and verified periods. */
  monthlyNetIncome: readonly bigint[];
  monthlyExpenses: bigint;
  monthlyExistingDebt: bigint;
  principal: bigint;
  months: number;
  disbursedOn: string;
}

function smallest(...values: bigint[]): bigint {
  return values.reduce((a, b) => (a < b ? a : b));
}

function divideDown(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator;
  return numerator < 0n && numerator % denominator !== 0n ? quotient - 1n : quotient;
}

function roundMoney(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

function parseDate(value: string): Date {
  const date = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw new Error('Ngày giải ngân mẫu không hợp lệ.');
  }
  return date;
}

function installmentDate(start: Date, offsetMonths: number): string {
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
    const principalPaid = index === months - 1 ? outstanding : payment - interest;
    outstanding -= principalPaid;
    return { principal: principalPaid, interest, total: principalPaid + interest, outstanding };
  });
}

export function quoteTestLoan(input: TestLoanInput) {
  const { monthlyNetIncome, monthlyExpenses, monthlyExistingDebt, principal, grade, months } = input;
  if (monthlyNetIncome.length < 3 || monthlyNetIncome.length > 6) {
    throw new Error('Cần từ 3 đến 6 kỳ thu nhập đã xác minh.');
  }
  if (monthlyExpenses < 0n || monthlyExistingDebt < 0n || principal < 0n) {
    throw new Error('Chi phí, nghĩa vụ nợ và số tiền vay phải từ 0 trở lên.');
  }

  const sortedIncome = [...monthlyNetIncome].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const count = sortedIncome.length;
  const mean = divideDown(sortedIncome.reduce((sum, item) => sum + item, 0n), BigInt(count));
  const median = divideDown(sortedIncome[Math.floor((count - 1) / 2)]! + sortedIncome[Math.floor(count / 2)]!, 2n);
  const netIncome = smallest(mean, median);
  const remainingCash = netIncome - monthlyExpenses - monthlyExistingDebt;
  const cap = smallest(netIncome * 30n / 100n, remainingCash * 70n / 100n, netIncome * 50n / 100n - monthlyExistingDebt);
  const maxMonthlyPayment = cap > 0n ? cap : 0n;
  const dtiBps = netIncome > 0n ? (monthlyExistingDebt * 10_000n) / netIncome : null;

  const terms = TEST_LOAN_TERMS[grade];
  const affordability = { netIncome, remainingCash, maxMonthlyPayment, dtiBps };
  if (!terms) {
    return { ...affordability, annualRateBps: null, estimatedLimit: null, schedule: null, reason: 'GRADE_D' as const };
  }
  if (!Number.isInteger(months) || months < 1 || months > terms.maxMonths) {
    throw new Error(`Hạng ${grade} dùng kỳ hạn từ 1 đến ${terms.maxMonths} tháng.`);
  }
  const date = parseDate(input.disbursedOn);

  const rate = BigInt(terms.annualRateBps);
  const growth = (MONTHLY_RATE_DENOMINATOR + rate) ** BigInt(months);
  const paymentFactor = rate * growth;
  const factorDenominator = MONTHLY_RATE_DENOMINATOR * (growth - MONTHLY_RATE_DENOMINATOR ** BigInt(months));
  const fromPrincipal = (amount: bigint) => monthlyAmounts(amount, rate, months, paymentFactor, factorDenominator);

  // Round down to a whole tVND for the simulation. The business rounding step is still open.
  let limit = smallest(terms.maximum, maxMonthlyPayment * factorDenominator / paymentFactor);
  // The last payment can differ after whole-unit rounding. Keep each installment within the monthly cap.
  while (limit >= TEST_LOAN_MINIMUM && fromPrincipal(limit).some((row) => row.total > maxMonthlyPayment)) {
    limit -= 1n;
  }
  const reference = { ...affordability, annualRateBps: terms.annualRateBps };
  if (limit < TEST_LOAN_MINIMUM) {
    return { ...reference, estimatedLimit: null, schedule: null, reason: 'NO_AMOUNT_IN_RANGE' as const };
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
  // Checking the selected principal also covers the occasional one-unit rounding jump.
  if (rows.some((row) => row.total > maxMonthlyPayment)) {
    return { ...reference, estimatedLimit: limit, schedule: null, reason: 'INSTALLMENT_OVER_CAP' as const };
  }
  const totalInterest = rows.reduce((sum, row) => sum + row.interest, 0n);
  return {
    ...reference, estimatedLimit: limit, reason: null,
    schedule: { rows, totalInterest, totalRepayable: principal + totalInterest },
  };
}
