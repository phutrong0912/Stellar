import { parseSmallestUnit } from './money.js';

/**
 * Mô hình tính lãi đơn cố định và phân bổ lịch trả nợ khớp 1-1 với Soroban Escrow.
 * Công thức chuẩn (theo SMART_CONTRACT_DESIGN.md):
 *   totalInterest = floor(principal * rateBps * termDays / (10_000 * 365))
 * Lãi phân bổ theo tỷ trọng phần gốc từng kỳ; phần dư làm tròn dồn vào kỳ cuối.
 */

export interface InstallmentPlanItem {
  ordinal: number;
  offsetDays: number;
  principalDue: string;
  interestDue: string;
  totalDue: string;
}

export interface LoanScheduleSummary {
  principal: string;
  rateBps: number;
  termDays: number;
  totalInterest: string;
  totalRepayable: string;
  installments: InstallmentPlanItem[];
}

export function calculateSimpleInterest(
  principalRaw: string,
  rateBps: number,
  termDays: number
): bigint {
  const principal = parseSmallestUnit(principalRaw);
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new Error(`Invalid rateBps (0..10000): ${rateBps}`);
  }
  if (!Number.isInteger(termDays) || termDays <= 0 || termDays > 3650) {
    throw new Error(`Invalid termDays (1..3650): ${termDays}`);
  }
  return (principal * BigInt(rateBps) * BigInt(termDays)) / (10_000n * 365n);
}

/**
 * Tạo lịch trả nợ đều nhau theo số kỳ mong muốn.
 * Phần gốc lẻ hoặc lãi lẻ do chia nguyên được cộng vào kỳ cuối để tổng gốc & lãi chính xác tuyệt đối.
 */
export function buildEqualInstallmentSchedule(params: {
  principal: string;
  rateBps: number;
  termDays: number;
  installmentCount: number;
}): LoanScheduleSummary {
  const principal = parseSmallestUnit(params.principal);
  const { rateBps, termDays, installmentCount } = params;

  if (!Number.isInteger(installmentCount) || installmentCount <= 0 || installmentCount > 24) {
    throw new Error(`Invalid installmentCount (1..24): ${installmentCount}`);
  }
  if (termDays < installmentCount) {
    throw new Error('termDays must be >= installmentCount');
  }

  const totalInterest = calculateSimpleInterest(params.principal, rateBps, termDays);
  const count = BigInt(installmentCount);
  const basePrincipal = principal / count;
  const principalRemainder = principal % count;

  const installments: InstallmentPlanItem[] = [];
  let allocatedInterest = 0n;

  for (let i = 1; i <= installmentCount; i += 1) {
    const isLast = i === installmentCount;
    const itemPrincipal = isLast ? basePrincipal + principalRemainder : basePrincipal;
    const itemInterest = isLast
      ? totalInterest - allocatedInterest
      : (totalInterest * itemPrincipal) / principal;

    allocatedInterest += itemInterest;
    const offsetDays = isLast
      ? termDays
      : Math.floor((termDays * i) / installmentCount);

    installments.push({
      ordinal: i,
      offsetDays,
      principalDue: itemPrincipal.toString(),
      interestDue: itemInterest.toString(),
      totalDue: (itemPrincipal + itemInterest).toString(),
    });
  }

  return {
    principal: principal.toString(),
    rateBps,
    termDays,
    totalInterest: totalInterest.toString(),
    totalRepayable: (principal + totalInterest).toString(),
    installments,
  };
}
