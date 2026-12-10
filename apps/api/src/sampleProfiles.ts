import {
  assessTestCredit, historyPoints, incomeVerificationPoints, overdueRecoveryPoints, newEnterpriseSample, sampleFreelance, sampleSalary,
  summarizeVerifiedFinances, type PaymentHistory, type SampleIncomeMonth,
  type TestLoanGrade, type FinancialEvidence, type SampleApplicantId, type SampleAssessment,
  type SampleCatalog, type SampleDocumentId,
} from '@stellar-p2p/shared';
import type { RepaymentEvidence } from './sampleRepaymentEvidence.js';

export const profilePolicy = 'PDF-DEMO-2026-12';

export const sampleProfiles = {
  'salary-worker': {
    id: 'salary-worker', name: 'An (mẫu)', segment: 'Người hưởng lương',
    description: 'Đối chiếu lương thực nhận với sao kê và chứng từ việc làm.',
    documents: ['bank-statement', 'payroll', 'employment-contract'],
  },
  'small-business': {
    id: 'small-business', name: 'Hộ kinh doanh Chi (mẫu)', segment: 'Hộ kinh doanh hoặc cá nhân kinh doanh',
    description: 'Đối chiếu tiền bán hàng, giá vốn, chi phí và công nợ.',
    documents: ['bank-statement', 'sales-invoice', 'operating-expenses', 'supplier-payments'],
  },
  'new-enterprise': {
    id: 'new-enterprise', name: 'Xưởng in Mộc (mẫu)', segment: 'Doanh nghiệp siêu nhỏ hoặc mới thành lập',
    description: 'Xưởng mới hoạt động bốn tháng, cần vốn nhập giấy cho các đơn hàng. Đánh giá từ tiền đã thu và chi phí đã đối chiếu.',
    documents: ['business-registration', 'business-bank-statement', 'paid-order', 'operating-expenses', 'supplier-payments'],
  },
  'independent-worker': {
    id: 'independent-worker', name: 'Bình (mẫu)', segment: 'Người làm tự do',
    description: 'Hồ sơ tương thích với dữ liệu mô phỏng trước đây.',
    documents: ['bank-statement'],
  },
} as const satisfies Record<SampleApplicantId, SampleCatalog['applicants'][number]>;

export const sampleProfilesInCatalog = [
  sampleProfiles['salary-worker'], sampleProfiles['small-business'], sampleProfiles['new-enterprise'],
];

export function profileFor(id: string) {
  return Object.hasOwn(sampleProfiles, id) ? sampleProfiles[id as SampleApplicantId] : undefined;
}

export function missingProfileDocuments(id: string, submitted: Iterable<SampleDocumentId>): SampleDocumentId[] {
  const known = new Set(submitted);
  return profileFor(id)?.documents.filter((item) => !known.has(item)) ?? [];
}

const businessCases = {
  'small-business': {
    ageMonths: 18, revenue: [23_000_000, 24_000_000, 25_000_000], costs: [15_000_000, 15_500_000, 16_000_000],
    debt: 500_000, supplierOnTime: 9, supplierDue: 10, loanPayments: { status: 'KNOWN', onTime: 9, due: 10 },
    reviewerPoints: { profit: 9, stability: 9, continuity: 4 },
  },
  'new-enterprise': {
    ...newEnterpriseSample, revenue: newEnterpriseSample.months.map((month) => month.received),
    costs: newEnterpriseSample.months.map((month) => month.costs), loanPayments: { status: 'NONE' },
    reviewerPoints: { profit: 9, stability: 9, continuity: 5 },
  },
} as const;

function gradeFor(score: number): TestLoanGrade {
  return score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
}

function withRepayments(baseline: PaymentHistory, repayments?: RepaymentEvidence): PaymentHistory {
  if (!repayments?.due || baseline.status === 'MISSING') return baseline;
  return baseline.status === 'KNOWN'
    ? { status: 'KNOWN', onTime: baseline.onTime + repayments.onTime, due: baseline.due + repayments.due }
    : { status: 'KNOWN', onTime: repayments.onTime, due: repayments.due };
}

export function incomeEvidenceReport(rows: SampleIncomeMonth[], assessedOn: string, business: boolean) {
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  const data = summarizeVerifiedFinances({
    assessedOn, termMonths: 1, debtsByPeriod: [0n],
    months: rows.map(({ month, received, costs }) => ({
      month, verified: true, incomeActivity: received > 0,
      netIncome: BigInt(received) - (business ? BigInt(costs) : 0n),
      expenses: business ? 0n : BigInt(costs),
    })),
  });
  if (data.status !== 'READY') return null;
  const ratio = (received: bigint, declared: bigint) => declared > 0n ? Number(received * 10_000n / declared) : null;
  const months = [...data.months].reverse();
  const verifiedRows = months.map(({ month }) => byMonth.get(month)!);
  const declared = verifiedRows.reduce((total, row) => total + BigInt(row.declared), 0n);
  const received = verifiedRows.reduce((total, row) => total + BigInt(row.received), 0n);
  return {
    assessedOn, months, ratioBps: ratio(received, declared),
    rows: verifiedRows.map((row) => ({ ...row, ratioBps: ratio(BigInt(row.received), BigInt(row.declared)) })),
  };
}

export function evaluatedProfile(id: string, termMonths: number, policy?: string | null, repayments?: RepaymentEvidence, storedIncome?: string | null) {
  const overdueDays = repayments?.overdueDays ?? 0;
  const business = id === 'small-business' ? businessCases['small-business']
    : id === 'new-enterprise' ? businessCases['new-enterprise'] : null;
  const fixture = id === 'independent-worker' ? sampleFreelance : sampleSalary;
  const saved = storedIncome ? JSON.parse(storedIncome) as { assessedOn: string; rows: SampleIncomeMonth[] } : null;
  const rows = saved?.rows ?? (id === 'new-enterprise' ? newEnterpriseSample.months.map((month) => ({ ...month })) : fixture.months.map((month, index) => {
    const received = business?.revenue[index] ?? Number(month.netIncome);
    return { month: month.month, declared: received, received, costs: business?.costs[index] ?? Number(month.expenses) };
  }));
  const assessedOn = id === 'new-enterprise' ? newEnterpriseSample.assessedOn : fixture.assessedOn;
  const income = incomeEvidenceReport(rows, saved?.assessedOn ?? assessedOn, Boolean(business));
  if (!income || income.ratioBps === null) return null;
  const incomePoints = incomeVerificationPoints(income.ratioBps);
  if (incomePoints === null) return null;
  if (policy === profilePolicy && business) {
    const evidence: FinancialEvidence = {
      assessedOn: income.assessedOn, months: income.months, termMonths,
      debtsByPeriod: Array.from({ length: termMonths }, () => BigInt(business.debt)),
    };
    const data = summarizeVerifiedFinances(evidence);
    if (data.status !== 'READY') return null;
    const debtRatio = data.dtiBps ?? 10_001n;
    const debtPoints = debtRatio < 2_000n ? 15 : debtRatio <= 3_000n ? 12 : debtRatio <= 4_000n ? 9 : debtRatio <= 5_000n ? 5 : 0;
    const { profit, stability, continuity } = business.reviewerPoints;
    const monthsOpen = business.ageMonths;
    const tenure = monthsOpen > 24 ? 5 : monthsOpen >= 12 ? 4 : monthsOpen >= 6 ? 3 : 2;
    const supplierPoints = Math.floor(10 * business.supplierOnTime / business.supplierDue);
    const loanPayments = withRepayments(business.loanPayments, repayments);
    const loanPoints = historyPoints(loanPayments);
    const recoveryPoints = overdueRecoveryPoints(overdueDays, loanPayments);
    if (loanPoints === null || recoveryPoints === null) return null;
    const debtStatusPoints = overdueDays > 0 ? 0 : 5;
    const components = [
      { label: 'Doanh thu, lợi nhuận và độ ổn định dòng tiền', points: incomePoints + profit + stability, maximum: 30 },
      { label: 'Nghĩa vụ nợ và khả năng trả', points: debtPoints + debtStatusPoints + (data.remainingCash > 0n ? 5 : 0), maximum: 25 },
      { label: 'Lịch sử thanh toán', points: supplierPoints + loanPoints + recoveryPoints, maximum: 25 },
      { label: 'Thời gian và tính liên tục hoạt động', points: tenure + continuity, maximum: 10 },
      { label: 'Chứng từ và độ nhất quán hồ sơ', points: 3 + 4 + 3, maximum: 10 },
    ];
    const score = components.reduce((sum, component) => sum + component.points, 0);
    const assessment: SampleAssessment = {
      score, grade: gradeFor(score), components,
      operatingMonths: monthsOpen,
      note: loanPayments.status === 'NONE'
        ? 'Có lịch sử trả nhà cung cấp. Chưa từng vay được 5/10 điểm lịch sử trả nợ và 2/5 điểm khắc phục quá hạn theo bảng Fintech.'
        : 'Đối chiếu dòng tiền thực thu, chi phí, công nợ và lịch sử thanh toán mẫu.',
      months: income.rows,
      incomeVerificationBps: income.ratioBps,
      existingMonthlyDebt: business.debt,
      ...(repayments?.due ? { repaymentHistory: repayments } : {}),
    };
    return { evidence, assessment };
  }

  if (id !== 'salary-worker' && id !== 'independent-worker') return null;
  const evidence = {
    ...fixture, termMonths, debtsByPeriod: Array.from({ length: termMonths }, () => fixture.debtsByPeriod[0] ?? null),
    assessedOn: income.assessedOn, months: income.months, verifiedIncomeBps: income.ratioBps,
    loanPayments: withRepayments(fixture.loanPayments, repayments),
    overdueDays: Math.max(fixture.overdueDays, overdueDays),
  };
  const result = assessTestCredit(evidence);
  if (result.status !== 'SCORED') return null;
  const c = result.components;
  const assessment: SampleAssessment = {
    score: result.score, grade: result.grade, operatingMonths: fixture.operatingMonths ?? 0,
    components: [
      { label: 'Thu nhập và độ ổn định', points: (c.incomeVerification ?? 0) + c.positiveIncome + c.incomeStability, maximum: 30 },
      { label: 'Nghĩa vụ nợ và khả năng trả', points: c.debtRatio + (c.debtStatus ?? 0) + c.cashFlow, maximum: 25 },
      { label: 'Lịch sử thanh toán', points: (c.recurringPayments ?? 0) + (c.loanPayments ?? 0) + (c.overdueRecovery ?? 0), maximum: 25 },
      { label: 'Thời gian và tính liên tục việc làm', points: c.tenure + c.continuity, maximum: 10 },
      { label: 'Chứng từ và độ nhất quán hồ sơ', points: c.identityAndProfession + c.documents + c.consistency, maximum: 10 },
    ],
    note: 'Dùng dữ liệu và cách chấm đã có của ca tài chính mẫu.',
    months: income.rows,
    incomeVerificationBps: income.ratioBps,
    existingMonthlyDebt: Number(evidence.debtsByPeriod[0] ?? 0),
    ...(repayments?.due ? { repaymentHistory: repayments } : {}),
  };
  return { evidence, assessment };
}
