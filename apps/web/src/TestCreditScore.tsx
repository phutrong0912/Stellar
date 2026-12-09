import { useState } from 'react';
import { assessTestCredit, type CreditEvidence } from '@stellar-p2p/shared';

const componentRows = [
  ['incomeVerification', 'Xác minh nguồn thu', 10], ['positiveIncome', 'Tháng có thu nhập dương', 10],
  ['incomeStability', 'Ổn định thu nhập', 10], ['debtRatio', 'Tỷ lệ nợ/thu nhập', 15],
  ['debtStatus', 'Tình trạng nợ', 5], ['cashFlow', 'Dòng tiền còn lại', 5],
  ['recurringPayments', 'Thanh toán định kỳ', 10], ['loanPayments', 'Lịch sử trả nợ', 10],
  ['overdueRecovery', 'Khắc phục quá hạn', 5], ['tenure', 'Thời gian hoạt động', 5],
  ['continuity', 'Tính liên tục', 5], ['identityAndProfession', 'Danh tính và nghề nghiệp', 3],
  ['documents', 'Chất lượng chứng từ', 4], ['consistency', 'Tính nhất quán', 3],
] as const;

const sampleSalary: CreditEvidence = {
  segment: 'SALARIED', assessedOn: '2026-12-07', termMonths: 3,
  months: ['2026-09', '2026-10', '2026-11'].map((month) => ({
    month, verified: true, netIncome: 10_000_000n, expenses: 5_000_000n, incomeActivity: true,
  })),
  debtsByPeriod: [1_000_000n, 1_000_000n, 1_000_000n],
  verifiedIncomeBps: 10_000, criticalEvidenceComplete: true, kycPassed: true,
  consentActive: true, fraudDetected: false, debtVerification: 'FULL', overdueDays: 0,
  recurringPayments: { status: 'KNOWN', onTime: 10, due: 10 },
  loanPayments: { status: 'KNOWN', onTime: 10, due: 10 },
  operatingMonths: 18, identityAndProfessionVerified: true, documents: 'COMPLETE', consistency: 'MATCH',
};
const salaryWithLatePayment: CreditEvidence = {
  ...sampleSalary, overdueDays: 7, loanPayments: { status: 'KNOWN', onTime: 10, due: 11 },
};
const samples: { title: string; evidence: CreditEvidence }[] = [
  { title: 'Người hưởng lương — chờ tỷ lệ xác minh', evidence: { ...sampleSalary, verifiedIncomeBps: null } },
  { title: 'Người hưởng lương — ca Fintech đã xác minh 100%', evidence: sampleSalary },
  { title: 'Người hưởng lương — ca quá hạn', evidence: salaryWithLatePayment },
  { title: 'Người hưởng lương — ca đã trả bù', evidence: { ...salaryWithLatePayment, overdueDays: 0 } },
  { title: 'Freelancer — ca chưa từng vay', evidence: {
    ...sampleSalary, segment: 'FREELANCER', operatingMonths: 10, debtsByPeriod: [0n, 0n, 0n],
    months: sampleSalary.months.map((entry, index) => ({
      ...entry, netIncome: 7_500_000n + 500_000n * BigInt(index), expenses: 4_000_000n,
    })),
    loanPayments: { status: 'NONE' }, recurringPayments: { status: 'KNOWN', onTime: 9, due: 10 },
  } },
];

export function TestCreditScore() {
  const [sampleIndex, setSampleIndex] = useState(0);
  const result = assessTestCredit(samples[sampleIndex]!.evidence);
  const breakdown = result.components;
  return (
    <section className="card sample-credit-score" aria-labelledby="sample-credit-title">
      <h2 id="sample-credit-title">2. Chấm điểm tín nhiệm theo ca mẫu</h2>
      <p>Các ca dùng dữ liệu giả lập theo PDF. Tỷ lệ xác minh nguồn thu chỉ lấy từ giá trị Fintech đã ghi trong ca mẫu.</p>
      <label>Ca chấm điểm
        <select value={sampleIndex} onChange={(event) => setSampleIndex(Number(event.target.value))}>
          {samples.map((sample, index) => <option key={sample.title} value={index}>{sample.title}</option>)}
        </select>
      </label>
      <p className="note" aria-live="polite">
        {result.score === null
          ? 'Chờ tỷ lệ xác minh nguồn thu. Chưa cấp điểm tổng hoặc hạng.'
          : <>Điểm mẫu <strong>{result.score}/100</strong> · Hạng <strong>{result.grade}</strong></>}
      </p>
      {breakdown && (
        <details>
          <summary>Xem điểm từng tiêu chí</summary>
          <table>
            <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Điểm mẫu</th></tr></thead>
            <tbody>
              {componentRows.map(([key, label, maximum]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{breakdown[key] === null ? 'Chờ xác minh' : `${breakdown[key]}/${maximum}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
