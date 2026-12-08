import { useState } from 'react';
import { quoteTestLoan, TEST_LOAN_MINIMUM, TEST_LOAN_TERMS, type TestLoanGrade } from '@stellar-p2p/shared';

const money = new Intl.NumberFormat('vi-VN');
const grades: TestLoanGrade[] = ['A', 'B', 'C', 'D'];
const reasons = {
  GRADE_D: 'Hạng D không có đề xuất vay trong bản thử.',
  NO_AMOUNT_IN_RANGE: 'Khả năng trả nợ chưa đủ cho mức vay tối thiểu ở kỳ hạn này.',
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
  const [expenses, setExpenses] = useState('5000000');
  const [existingDebt, setExistingDebt] = useState('1000000');
  const [principal, setPrincipal] = useState('3000000');
  const [months, setMonths] = useState(3);
  const [disbursedOn, setDisbursedOn] = useState('2026-12-07');

  let quote: ReturnType<typeof quoteTestLoan> | undefined;
  let error: string | undefined;
  try {
    quote = quoteTestLoan({
      grade, months, disbursedOn,
      monthlyNetIncome: incomes.slice(0, incomeCount).map((value, index) => parseMoney(value, `Thu nhập tháng ${index + 1}`)),
      monthlyExpenses: parseMoney(expenses, 'Chi phí'),
      monthlyExistingDebt: parseMoney(existingDebt, 'Nghĩa vụ nợ'),
      principal: parseMoney(principal, 'Số tiền vay'),
    });
  } catch (err) {
    error = err instanceof Error ? err.message : 'Chưa tính được khoản vay mẫu.';
  }

  const terms = TEST_LOAN_TERMS[grade];
  return (
    <section className="card loan-quote" aria-labelledby="loan-quote-title">
      <h2 id="loan-quote-title">3. Mô phỏng hạn mức và lịch trả góp tVND</h2>
      <p>Dữ liệu và hạng tín nhiệm dùng để thử công thức. Hạn mức hiển thị là giá trị tham chiếu.</p>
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
        <label>Số tháng thu nhập mẫu
          <select value={incomeCount} onChange={(event) => setIncomeCount(Number(event.target.value))}>
            {[3, 4, 5, 6].map((count) => <option key={count}>{count}</option>)}
          </select>
        </label>
        {incomes.slice(0, incomeCount).map((income, index) => (
          <label key={index}>Thu nhập ròng tháng {index + 1}
            <input inputMode="numeric" value={income} onChange={(event) => {
              const value = event.target.value;
              setIncomes(incomes.map((item, position) => position === index ? value : item));
            }} />
          </label>
        ))}
        <label>Chi phí mỗi tháng
          <input inputMode="numeric" value={expenses} onChange={(event) => setExpenses(event.target.value)} />
        </label>
        <label>Nợ đang trả mỗi tháng
          <input inputMode="numeric" value={existingDebt} onChange={(event) => setExistingDebt(event.target.value)} />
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

      {error && <p className="pill pill-err" role="alert">{error}</p>}
      {quote && (
        <div aria-live="polite">
          <div className="note">
            <div>Dòng tiền còn lại <strong>{money.format(quote.remainingCash)} tVND</strong></div>
            <div>Tỷ lệ nợ/thu nhập <strong>{quote.dtiBps === null ? 'Không xác định' : percent(quote.dtiBps)}</strong></div>
            <div>Mức trả tối đa mỗi tháng <strong>{money.format(quote.maxMonthlyPayment)} tVND</strong></div>
            <div>Hạn mức tham chiếu <strong>{quote.estimatedLimit === null ? 'Chưa có' : `${money.format(quote.estimatedLimit)} tVND`}</strong></div>
            {quote.annualRateBps !== null && <div>Lãi suất năm <strong>{percent(quote.annualRateBps)}</strong></div>}
          </div>
          {grade === 'B' && <p>Hạng B cần xác minh thêm thu nhập và nghĩa vụ nợ.</p>}
          {grade === 'C' && <p>Hạng C cần thẩm định thủ công.</p>}
          {quote.reason && <p className="pill pill-warn">{reasons[quote.reason]}</p>}
          {quote.reason === 'ABOVE_LIMIT' && quote.estimatedLimit !== null && (
            <button type="button" onClick={() => setPrincipal(String(quote?.estimatedLimit))}>Dùng hạn mức tham chiếu</button>
          )}
          {quote.schedule && (
            <>
              <p>Tổng lãi <strong>{money.format(quote.schedule.totalInterest)} tVND</strong> · Tổng trả{' '}
                <strong>{money.format(quote.schedule.totalRepayable)} tVND</strong> · Phí dịch vụ 0 tVND</p>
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
