import {
  assessTestCredit, sampleFreelance, sampleSalary, summarizeVerifiedFinances,
  type TestLoanGrade, type FinancialEvidence, type SampleApplicantId, type SampleAssessment,
  type SampleCatalog, type SampleDocumentId,
} from '@stellar-p2p/shared';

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
    debt: 500_000, supplierOnTime: 9, supplierDue: 10, loanHistoryPoints: 9, neverBorrowed: false,
    reviewerPoints: { receipts: 8, profit: 9, stability: 9, continuity: 4 },
  },
  'new-enterprise': {
    ageMonths: 4, revenue: [42_000_000, 47_000_000, 51_000_000], costs: [34_000_000, 38_000_000, 41_000_000],
    debt: 1_000_000, supplierOnTime: 6, supplierDue: 6, loanHistoryPoints: 5, neverBorrowed: true,
    reviewerPoints: { receipts: 9, profit: 9, stability: 9, continuity: 5 },
  },
} as const;

function gradeFor(score: number): TestLoanGrade {
  return score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
}

export function evaluatedProfile(id: string, termMonths: number, policy?: string | null) {
  const business = id === 'small-business' ? businessCases['small-business']
    : id === 'new-enterprise' ? businessCases['new-enterprise'] : null;
  if (policy === profilePolicy && business) {
    const months = sampleSalary.months.map((month, index) => ({
      ...month, netIncome: BigInt(business.revenue[index]! - business.costs[index]!), expenses: 0n,
    }));
    const evidence: FinancialEvidence = {
      assessedOn: sampleSalary.assessedOn, months, termMonths,
      debtsByPeriod: Array.from({ length: termMonths }, () => BigInt(business.debt)),
    };
    const data = summarizeVerifiedFinances(evidence);
    if (data.status !== 'READY') return null;
    const debtRatio = data.dtiBps ?? 10_001n;
    const debtPoints = debtRatio < 2_000n ? 15 : debtRatio <= 3_000n ? 12 : debtRatio <= 4_000n ? 9 : debtRatio <= 5_000n ? 5 : 0;
    const { receipts, profit, stability, continuity } = business.reviewerPoints;
    const monthsOpen = business.ageMonths;
    const tenure = monthsOpen > 24 ? 5 : monthsOpen >= 12 ? 4 : monthsOpen >= 6 ? 3 : 2;
    const supplierPoints = Math.floor(10 * business.supplierOnTime / business.supplierDue);
    const components = [
      { label: 'Doanh thu, lợi nhuận và độ ổn định dòng tiền', points: receipts + profit + stability, maximum: 30 },
      { label: 'Nghĩa vụ nợ và khả năng trả', points: debtPoints + 5 + (data.remainingCash > 0n ? 5 : 0), maximum: 25 },
      { label: 'Lịch sử thanh toán', points: supplierPoints + business.loanHistoryPoints + 5, maximum: 25 },
      { label: 'Thời gian và tính liên tục hoạt động', points: tenure + continuity, maximum: 10 },
      { label: 'Chứng từ và độ nhất quán hồ sơ', points: 3 + 4 + 3, maximum: 10 },
    ];
    const score = components.reduce((sum, component) => sum + component.points, 0);
    const assessment: SampleAssessment = {
      score, grade: gradeFor(score), components,
      operatingMonths: monthsOpen,
      note: business.neverBorrowed
        ? 'Có lịch sử trả nhà cung cấp. Mục chưa từng vay dùng 5/10 điểm trung tính theo giả định của ca demo.'
        : 'Đối chiếu dòng tiền thực thu, chi phí, công nợ và lịch sử thanh toán mẫu.',
      months: months.map((month, index) => ({
        month: month.month, received: business.revenue[index]!, costs: business.costs[index]!,
      })),
      existingMonthlyDebt: business.debt,
    };
    return { evidence, assessment };
  }

  const fixture = id === 'salary-worker' ? sampleSalary : id === 'independent-worker' ? sampleFreelance : null;
  if (!fixture) return null;
  const evidence = {
    ...fixture, termMonths, debtsByPeriod: Array.from({ length: termMonths }, () => fixture.debtsByPeriod[0] ?? null),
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
    months: evidence.months.map((month) => ({ month: month.month, received: Number(month.netIncome), costs: Number(month.expenses) })),
    existingMonthlyDebt: Number(evidence.debtsByPeriod[0] ?? 0),
  };
  return { evidence, assessment };
}
