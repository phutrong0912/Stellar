import { useState } from 'react';
import { assessTestCredit, testCreditSamples } from '@stellar-p2p/shared';

const componentRows = [
  ['incomeVerification', 'Xác minh nguồn thu', 10], ['positiveIncome', 'Tháng có thu nhập dương', 10],
  ['incomeStability', 'Ổn định thu nhập', 10], ['debtRatio', 'Tỷ lệ nợ/thu nhập', 15],
  ['debtStatus', 'Tình trạng nợ', 5], ['cashFlow', 'Dòng tiền còn lại', 5],
  ['recurringPayments', 'Thanh toán định kỳ', 10], ['loanPayments', 'Lịch sử trả nợ', 10],
  ['overdueRecovery', 'Khắc phục quá hạn', 5], ['tenure', 'Thời gian hoạt động', 5],
  ['continuity', 'Tính liên tục', 5], ['identityAndProfession', 'Danh tính và nghề nghiệp', 3],
  ['documents', 'Chất lượng chứng từ', 4], ['consistency', 'Tính nhất quán', 3],
] as const;

export function TestCreditScore() {
  const [sampleIndex, setSampleIndex] = useState(0);
  const result = assessTestCredit(testCreditSamples[sampleIndex]!.evidence);
  const breakdown = result.components;
  return (
    <section className="card sample-credit-score" aria-labelledby="sample-credit-title">
      <h2 id="sample-credit-title">2. Chấm điểm tín nhiệm theo ca mẫu</h2>
      <p>Các ca dùng dữ liệu giả lập theo PDF. Tỷ lệ xác minh nguồn thu chỉ lấy từ giá trị Fintech đã ghi trong ca mẫu.</p>
      <label>Ca chấm điểm
        <select value={sampleIndex} onChange={(event) => setSampleIndex(Number(event.target.value))}>
          {testCreditSamples.map((sample, index) => <option key={sample.title} value={index}>{sample.title}</option>)}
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
