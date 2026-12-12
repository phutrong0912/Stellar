import { useState } from 'react';
import { parseCalendarDate, quoteTestLoan, TEST_LOAN_MINIMUM, TEST_LOAN_TERMS, type TestLoanGrade } from '@stellar-p2p/shared';

const money = new Intl.NumberFormat('vi-VN');
const grades: TestLoanGrade[] = ['A', 'B', 'C', 'D'];
const reasons = {
  GRADE_D: 'Hạng D không có đề xuất vay trong bản thử.',
  INCOME_WINDOW: 'Cần ít nhất 3 tháng liên tục đã xác minh.',
  DEBT_SCHEDULE: 'Còn thiếu dữ liệu nợ trong kỳ hạn vay.',
  INELIGIBLE_LIMIT: 'Khả năng trả nợ chưa đủ cho mức vay tối thiểu ở kỳ hạn này.',
  BELOW_MINIMUM: `Mức vay tối thiểu là ${money.format(TEST_LOAN_MINIMUM)} tVND.`,
  ABOVE_LIMIT: 'Số tiền yêu cầu vượt hạn mức tham chiếu.',
  INSTALLMENT_OVER_CAP: 'Có kỳ trả vượt mức trả tối đa sau khi làm tròn.',
};

function parseMoney(value: string, label: string): bigint {
  if (!/^-?\d{1,20}$/.test(value.trim())) throw new Error(`${label} phải là số nguyên tVND.`);
  return BigInt(value.trim());
}

function percent(bps: bigint | number) {
  const value = BigInt(bps);
  const fraction = (value % 100n).toString().padStart(2, '0').replace(/0+$/, '');
  return `${money.format(value / 100n)}${fraction ? ',' + fraction : ''}%`;
}

function dateLabel(iso: string) {
  return iso.split('-').reverse().join('/');
}

export function TestLoanQuote() {
  const [grade, setGrade] = useState<TestLoanGrade>('A');
  const [incomeCount, setIncomeCount] = useState(3);
  const [incomes, setIncomes] = useState(Array<string>(6).fill('10000000'));
  const [expenses, setExpenses] = useState(Array<string>(6).fill('5000000'));
  const [debts, setDebts] = useState(Array<string>(6).fill('1000000'));
  const [principal, setPrincipal] = useState('3000000');
  const [months, setMonths] = useState(3);
  const [disbursedOn, setDisbursedOn] = useState('2026-12-07');

  let quote: ReturnType<typeof quoteTestLoan> | undefined;
  let error: string | undefined;
  try {
    const assessment = parseCalendarDate(disbursedOn);
    quote = quoteTestLoan({
      grade, termMonths: months, disbursedOn, assessedOn: disbursedOn,
      months: incomes.slice(0, incomeCount).map((value, index) => {
        const month = new Date(assessment);
        month.setUTCMonth(assessment.getUTCMonth() - incomeCount + index, 1);
        const netIncome = parseMoney(value, `Thu nhập tháng ${index + 1}`);
        return {
          month: month.toISOString().slice(0, 7), verified: true, netIncome,
          expenses: parseMoney(expenses[index]!, `Chi phí tháng ${index + 1}`),
          incomeActivity: netIncome > 0n,
        };
      }),
      debtsByPeriod: debts.slice(0, months).map((value, index) => parseMoney(value, `Nợ kỳ ${index + 1}`)),
      principal: parseMoney(principal, 'Số tiền vay'),
    });
  } catch (err) {
    error = err instanceof Error ? err.message : 'Chưa tính được khoản vay mẫu.';
  }

  const terms = TEST_LOAN_TERMS[grade];
  return (
    <section className="card loan-quote" id="han-muc" tabIndex={-1} aria-labelledby="loan-quote-title">
      <h2 id="loan-quote-title">Hạn mức và lịch trả góp</h2>
      {quote && quote.remainingCash !== null && (
        <dl className="calculator-results" aria-live="polite">
          <div><dt>Hạn mức tham chiếu</dt><dd>{quote.estimatedLimit === null ? 'Chưa có' : `${money.format(quote.estimatedLimit)} tVND`}</dd></div>
          <div><dt>Mức trả tối đa mỗi tháng</dt><dd>{money.format(quote.maxMonthlyPayment!)} tVND</dd></div>
          <div><dt>Dòng tiền còn lại</dt><dd>{money.format(quote.remainingCash)} tVND</dd></div>
          {quote.annualRateBps !== null && <div><dt>Lãi suất năm</dt><dd>{percent(quote.annualRateBps)}</dd></div>}
        </dl>
      )}
      <div className="form-grid">
        <label>Hạng tín nhiệm mẫu
          <select value={grade} onChange={(event) => {
            const nextGrade = event.target.value as TestLoanGrade;
            setGrade(nextGrade);
            setMonths(Math.min(months, TEST_LOAN_TERMS[nextGrade]?.maxMonths ?? 3));
          }}>
            {grades.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>Số tiền muốn vay
          <input inputMode="numeric" value={principal} onChange={(event) => setPrincipal(event.target.value)} />
        </label>
        <label>Kỳ hạn (tháng)
          <select disabled={!terms} value={months} onChange={(event) => setMonths(Number(event.target.value))}>
            {Array.from({ length: terms?.maxMonths ?? 3 }, (_, index) => <option key={index}>{index + 1}</option>)}
          </select>
        </label>
        <label>Ngày giải ngân mẫu
          <input type="date" value={disbursedOn} onChange={(event) => setDisbursedOn(event.target.value)} />
        </label>
      </div>
      <details className="calculator-inputs">
        <summary>Chỉnh thu nhập, chi phí và nợ hiện có</summary>
        <div className="form-grid">
          <label>Số tháng thu nhập mẫu
            <select value={incomeCount} onChange={(event) => setIncomeCount(Number(event.target.value))}>
              {[3, 4, 5, 6].map((count) => <option key={count}>{count}</option>)}
            </select>
          </label>
          {incomes.slice(0, incomeCount).map((income, index) => (
            <label key={'income-' + index}>Thu nhập ròng tháng {index + 1}
              <input inputMode="numeric" value={income} onChange={(event) => {
                const value = event.target.value;
                setIncomes(incomes.map((item, position) => position === index ? value : item));
              }} />
            </label>
          ))}
          {expenses.slice(0, incomeCount).map((expense, index) => (
            <label key={'expense-' + index}>Chi phí tháng {index + 1}
              <input inputMode="numeric" value={expense} onChange={(event) => {
                const value = event.target.value;
                setExpenses(expenses.map((item, position) => position === index ? value : item));
              }} />
            </label>
          ))}
          {debts.slice(0, months).map((debt, index) => (
            <label key={'debt-' + index}>Nợ hiện có cần trả kỳ {index + 1}
              <input inputMode="numeric" value={debt} onChange={(event) => {
                const value = event.target.value;
                setDebts(debts.map((item, position) => position === index ? value : item));
              }} />
            </label>
          ))}
        </div>
      </details>

      {error && <p className="pill pill-err" role="alert">{error}</p>}
      {quote && (
        <div aria-live="polite">
          {quote.remainingCash !== null && (
            <details>
              <summary>Các số liệu dùng để tính</summary>
              <dl className="status-row">
                <div><dt>Thu nhập dùng để tính</dt><dd>{money.format(quote.netIncome!)} tVND</dd></div>
                <div><dt>Chi phí dùng để tính</dt><dd>{money.format(quote.monthlyExpenses!)} tVND</dd></div>
                <div><dt>Nợ cao nhất trong kỳ hạn</dt><dd>{money.format(quote.existingDebt!)} tVND</dd></div>
                <div><dt>Tỷ lệ nợ/thu nhập</dt><dd>{quote.dtiBps === null ? 'Không xác định' : percent(quote.dtiBps)}</dd></div>
              </dl>
            </details>
          )}
          {grade === 'B' && <p>Hạng B cần xác minh thêm thu nhập và nghĩa vụ nợ.</p>}
          {grade === 'C' && <p>Hạng C cần thẩm định thủ công.</p>}
          {quote.principal.toString() !== principal.trim() && (
            <p>Số tiền dùng để tính đã làm tròn xuống <strong>{money.format(quote.principal)} tVND</strong>.</p>
          )}
          {quote.reason && <p className="pill pill-warn">{reasons[quote.reason]}</p>}
          {quote.reason === 'ABOVE_LIMIT' && quote.estimatedLimit !== null && (
            <button type="button" onClick={() => setPrincipal(String(quote?.estimatedLimit))}>Dùng hạn mức tham chiếu</button>
          )}
          {quote.schedule && (
            <>
              <p>Tổng lãi <strong>{money.format(quote.schedule.totalInterest)} tVND</strong> · Tổng trả{' '}
                <strong>{money.format(quote.schedule.totalRepayable)} tVND</strong> · Phí dịch vụ 0 tVND</p>
              <div className="amortization-chart" aria-label="Biểu đồ phân bổ gốc và lãi theo từng kỳ">
                <div className="chart-legend">
                  <span><i className="legend-dot is-principal" aria-hidden="true" /> Tiền gốc</span>
                  <span><i className="legend-dot is-interest" aria-hidden="true" /> Tiền lãi</span>
                </div>
                <div className="chart-rows">
                  {quote.schedule.rows.map((row, index) => {
                    const total = Number(row.total) || 1;
                    const principalPct = Math.round((Number(row.principal) / total) * 1000) / 10;
                    const interestPct = Math.max(0, Math.round((100 - principalPct) * 10) / 10);
                    return (
                      <div className="chart-row" key={row.dueDate}>
                        <span className="chart-label">Kỳ {index + 1}</span>
                        <div className="chart-bar" role="img" aria-label={`Kỳ ${index + 1}: gốc ${money.format(row.principal)} tVND, lãi ${money.format(row.interest)} tVND`}>
                          <span className="chart-seg is-principal" style={{ width: `${principalPct}%` }} />
                          <span className="chart-seg is-interest" style={{ width: `${interestPct}%` }} />
                        </div>
                        <span className="chart-value mono">{money.format(row.total)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="loan-quote-table" tabIndex={0} role="region" aria-label="Lịch trả nợ mẫu">
                <table>
                  <thead>
                    <tr><th scope="col">Ngày đến hạn</th><th scope="col">Gốc</th><th scope="col">Lãi</th>
                      <th scope="col">Tổng kỳ</th><th scope="col">Dư nợ gốc</th></tr>
                  </thead>
                  <tbody>
                    {quote.schedule.rows.map((row) => (
                      <tr key={row.dueDate}>
                        <th scope="row"><time dateTime={row.dueDate}>{dateLabel(row.dueDate)}</time></th>
                        <td>{money.format(row.principal)}</td><td>{money.format(row.interest)}</td>
                        <td><strong>{money.format(row.total)}</strong></td><td>{money.format(row.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
