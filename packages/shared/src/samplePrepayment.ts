import { amortizeRemaining } from './testLoanQuote.js';
import { parseCalendarDate } from './verifiedFinances.js';

export interface PrepaymentInstallment {
  number: number;
  dueDate: string;
  principal: number;
  interest: number;
  paidPrincipal: number;
  paidInterest: number;
}

export interface PrepaymentSchedule {
  annualRateBps: number;
  asOf: string;
  accruedThrough: string;
  carriedInterest: number;
  installments: PrepaymentInstallment[];
}

export interface PrepaymentAllocation {
  overdueInterest: number;
  overduePrincipal: number;
  dueInterest: number;
  accruedInterest: number;
  duePrincipal: number;
  prepaidPrincipal: number;
}

export interface SamplePrepaymentPayment {
  date: string;
  amount: number;
  allocation: PrepaymentAllocation;
}

export interface SamplePrepaymentRevision {
  version: number;
  schedule: PrepaymentSchedule;
  payment: SamplePrepaymentPayment | null;
}

const unpaidPrincipal = (row: PrepaymentInstallment) => row.principal - row.paidPrincipal;
const unpaidInterest = (row: PrepaymentInstallment) => row.interest - row.paidInterest;
export const prepaymentPrincipal = (rows: PrepaymentInstallment[]) => rows.reduce((sum, row) => sum + unpaidPrincipal(row), 0);

function actualInterest(principal: number, rateBps: number, from: string, to: string) {
  const days = Math.max(0, (parseCalendarDate(to).getTime() - parseCalendarDate(from).getTime()) / 86_400_000);
  const denominator = 365n * 10_000n;
  const value = BigInt(principal) * BigInt(rateBps) * BigInt(days);
  return Number((value + denominator / 2n) / denominator);
}

export function simulatePrepayment(schedule: PrepaymentSchedule, date: string, amount: number) {
  parseCalendarDate(date);
  if (date < schedule.asOf) throw new Error('Ngày trả thêm phải từ ngày ghi nhận gần nhất trở đi.');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Nhập số tiền trả thêm nguyên và lớn hơn 0.');

  const rows = schedule.installments.map((row) => ({ ...row }));
  const overdue = rows.filter((row) => row.dueDate < date);
  const due = rows.filter((row) => row.dueDate === date);
  const future = rows.filter((row) => row.dueDate > date && unpaidPrincipal(row) > 0);
  const previouslyNext = rows.find((row) => row.dueDate > schedule.asOf && unpaidPrincipal(row) > 0);
  const latestDueDate = rows.filter((row) => row.dueDate <= date).at(-1)?.dueDate;
  const accrueFrom = latestDueDate && latestDueDate > schedule.accruedThrough ? latestDueDate : schedule.accruedThrough;
  const principalBefore = prepaymentPrincipal(rows);
  const currentInterest = future.length ? actualInterest(principalBefore, schedule.annualRateBps, accrueFrom, date)
    + (previouslyNext && previouslyNext.dueDate > date ? schedule.carriedInterest : 0) : 0;

  let available = amount;
  function take(owed: number) {
    const paid = Math.min(owed, available);
    available -= paid;
    return paid;
  }
  function payRows(items: PrepaymentInstallment[], part: 'paidPrincipal' | 'paidInterest') {
    return items.reduce((sum, row) => {
      const paid = take(part === 'paidPrincipal' ? unpaidPrincipal(row) : unpaidInterest(row));
      row[part] += paid;
      return sum + paid;
    }, 0);
  }

  const allocation = {
    overdueInterest: payRows(overdue, 'paidInterest'),
    overduePrincipal: payRows(overdue, 'paidPrincipal'),
    dueInterest: payRows(due, 'paidInterest'),
    accruedInterest: take(currentInterest),
    duePrincipal: payRows(due, 'paidPrincipal'),
    prepaidPrincipal: take(prepaymentPrincipal(future)),
  };
  if (available > 0) throw new Error('Số tiền vượt tổng gốc và lãi phải trả tại ngày đã chọn.');
  const carriedInterest = currentInterest - allocation.accruedInterest;
  const accruedThrough = date > accrueFrom ? date : accrueFrom;
  const futurePrincipal = prepaymentPrincipal(future) - allocation.prepaidPrincipal;
  if (future.length) {
    const updated = amortizeRemaining(BigInt(futurePrincipal), schedule.annualRateBps, future.length);
    for (const [index, row] of future.entries()) {
      row.principal = Number(updated[index]!.principal);
      row.interest = Number(updated[index]!.interest);
      if (index === 0 && futurePrincipal > 0) {
        const startsOnScheduledDate = date === latestDueDate && date === accruedThrough;
        if (!startsOnScheduledDate) {
          const maturedPrincipal = prepaymentPrincipal([...overdue, ...due]);
          row.interest = actualInterest(futurePrincipal + maturedPrincipal, schedule.annualRateBps, accruedThrough, row.dueDate);
        }
        row.interest += carriedInterest;
      }
    }
  }
  return {
    schedule: { ...schedule, asOf: date, accruedThrough, carriedInterest, installments: rows },
    payment: { date, amount, allocation },
  };
}
