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
    <section className="card sample-credit-score" id="cham-diem" tabIndex={-1} aria-labelledby="sample-credit-title">
      <h2 id="sample-credit-title">Điểm tín nhiệm</h2>
      <p>Chọn một tình huống để xem điểm và từng tiêu chí. Kết quả dùng dữ liệu có sẵn của tình huống.</p>
      <label>Tình huống mẫu
        <select value={sampleIndex} onChange={(event) => setSampleIndex(Number(event.target.value))}>
          {testCreditSamples.map((sample, index) => <option key={sample.title} value={index}>{sample.title}</option>)}
        </select>
      </label>
      {result.score === null ? (
        <p className="note" role="status">Chờ tỷ lệ xác minh nguồn thu. Chưa có điểm tổng hoặc hạng.</p>
      ) : (
        <div className="assessment-score">
          <div role="status"><strong>{result.score}<small>/100</small></strong><span>Điểm mẫu</span></div>
          <span className="assessment-grade">Hạng {result.grade}</span>
          <progress value={result.score} max={100} aria-label="Điểm tín nhiệm mẫu trên 100" />
        </div>
      )}
      {breakdown && (
        <details>
          <summary>Xem điểm từng tiêu chí</summary>
          <table>
            <thead><tr><th scope="col">Tiêu chí</th><th scope="col">Điểm mẫu</th></tr></thead>
            <tbody>
              {componentRows.map(([key, label, maximum]) => {
                const points = breakdown[key];
                const ratio = points === null || maximum <= 0 ? 0 : Math.min(100, Math.round((points / maximum) * 100));
                const tone = points === null ? 'zero' : ratio >= 80 ? 'high' : ratio >= 50 ? 'mid' : ratio > 0 ? 'low' : 'zero';
                return (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td>
                      <div className="score-table-cell">
                        <span className="mono">{points === null ? 'Chờ xác minh' : `${points}/${maximum}`}</span>
                        {points !== null && (
                          <div className="score-bar-track score-bar-compact" aria-hidden="true">
                            <span className={`score-bar-fill tone-${tone}`} style={{ width: `${ratio}%` }} />
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
