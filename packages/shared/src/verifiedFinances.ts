export interface VerifiedMonth {
  month: string;
  verified: boolean;
  netIncome: bigint;
  expenses: bigint;
  incomeActivity: boolean;
}

export interface FinancialEvidence {
  /** Assessment date in the Vietnam calendar (YYYY-MM-DD). */
  assessedOn: string;
  months: readonly VerifiedMonth[];
  /** Existing payments per monthly loan period, starting at proposed disbursement. Null is unknown. */
  debtsByPeriod: readonly (bigint | null)[];
  termMonths: number;
}

export function parseCalendarDate(value: string): Date {
  const date = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw new Error('Ngày không hợp lệ.');
  }
  return date;
}

function divideDown(value: bigint, denominator: bigint): bigint {
  const quotient = value / denominator;
  return value < 0n && value % denominator !== 0n ? quotient - 1n : quotient;
}

function statistics(values: bigint[]) {
  const sorted = values.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const count = sorted.length;
  return {
    minimum: sorted[0]!,
    medianTwice: sorted[Math.floor((count - 1) / 2)]! + sorted[Math.floor(count / 2)]!,
    sum: sorted.reduce((total, value) => total + value, 0n),
    count: BigInt(count),
  };
}

export function summarizeVerifiedFinances(evidence: FinancialEvidence) {
  const { termMonths, debtsByPeriod } = evidence;
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 6) {
    throw new Error('Kỳ hạn phải từ 1 đến 6 tháng.');
  }
  const date = parseCalendarDate(evidence.assessedOn);
  const byMonth = new Map<string, VerifiedMonth>();
  for (const item of evidence.months) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(item.month) || byMonth.has(item.month)) {
      throw new Error('Tháng dữ liệu không hợp lệ hoặc bị trùng.');
    }
    byMonth.set(item.month, item);
  }

  const months: VerifiedMonth[] = [];
  for (let offset = 1; offset <= 6; offset += 1) {
    const month = new Date(date);
    month.setUTCMonth(date.getUTCMonth() - offset, 1);
    const item = byMonth.get(month.toISOString().slice(0, 7));
    if (!item?.verified) break;
    if (item.expenses < 0n) throw new Error('Chi phí không được âm.');
    months.push(item);
  }
  if (months.length < 3) return { status: 'NEED_MORE_DATA', reason: 'INCOME_WINDOW' } as const;

  const debts = debtsByPeriod.slice(0, termMonths);
  if (debts.length < termMonths || debts.some((debt) => debt === null)) {
    return { status: 'NEED_MORE_DATA', reason: 'DEBT_SCHEDULE' } as const;
  }
  let existingDebt = 0n;
  for (const debt of debts) {
    if (debt === null) continue;
    if (debt < 0n) throw new Error('Nghĩa vụ nợ không được âm.');
    if (debt > existingDebt) existingDebt = debt;
  }

  const income = statistics(months.map((month) => month.netIncome));
  const costs = statistics(months.map((month) => month.expenses));
  const meanIncome = divideDown(income.sum, income.count);
  const medianIncome = divideDown(income.medianTwice, 2n);
  const meanExpenses = (costs.sum + costs.count - 1n) / costs.count;
  const medianExpenses = (costs.medianTwice + 1n) / 2n;
  const netIncome = meanIncome < medianIncome ? meanIncome : medianIncome;
  const monthlyExpenses = meanExpenses > medianExpenses ? meanExpenses : medianExpenses;
  const remainingCash = netIncome - monthlyExpenses - existingDebt;
  const cap = [netIncome * 30n / 100n, remainingCash * 70n / 100n, netIncome * 50n / 100n - existingDebt]
    .reduce((a, b) => a < b ? a : b);
  return {
    status: 'READY' as const, months, netIncome, monthlyExpenses, existingDebt, remainingCash,
    maxMonthlyPayment: cap > 0n ? cap : 0n,
    dtiBps: netIncome > 0n ? existingDebt * 10_000n / netIncome : null,
    lowestNetIncome: income.minimum,
    medianIncomeTwice: income.medianTwice,
  };
}
