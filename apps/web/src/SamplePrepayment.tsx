import { useRef, useState } from 'react';
import {
  prepaymentPrincipal, simulatePrepayment, type PrepaymentAllocation, type PrepaymentSchedule, type SamplePrepaymentRevision,
} from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const money = new Intl.NumberFormat('vi-VN');
const allocationLabels: [keyof PrepaymentAllocation, string][] = [
  ['overdueInterest', 'Lãi quá hạn'],
  ['overduePrincipal', 'Gốc quá hạn'],
  ['dueInterest', 'Lãi đến hạn'],
  ['accruedInterest', 'Lãi đã phát sinh'],
  ['duePrincipal', 'Gốc đến hạn'],
  ['prepaidPrincipal', 'Gốc trả trước hạn'],
];

function Schedule({ schedule, label }: { schedule: PrepaymentSchedule; label: string }) {
  return (
    <div className="loan-quote-table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr><th scope="col">Kỳ</th><th scope="col">Ngày đến hạn</th><th scope="col">Gốc còn lại</th><th scope="col">Lãi còn lại</th></tr></thead>
        <tbody>{schedule.installments.map((row) => (
          <tr key={row.number}>
            <th scope="row">{row.number}</th>
            <td><time dateTime={row.dueDate}>{row.dueDate.split('-').reverse().join('/')}</time></td>
            <td>{money.format(row.principal - row.paidPrincipal)} tVND</td>
            <td>{money.format(row.interest - row.paidInterest)} tVND</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function SamplePrepayment({ apiBase, loanId }: { apiBase: string; loanId: string }) {
  const path = '/loan-requests/' + loanId + '/prepayments';
  const [history, setHistory] = useState<SamplePrepaymentRevision[]>([]);
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof simulatePrepayment> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const intent = useRef<string | null>(null);
  const latest = history.at(-1);

  async function load() {
    setBusy(true);
    setError('');
    try {
      const rows = await request<SamplePrepaymentRevision[]>(apiBase, path);
      setHistory(rows);
      const min = rows.at(-1)!.schedule.asOf;
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      setDate(today > min ? today : min);
      setPreview(null);
      intent.current = null;
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  function calculate() {
    if (!latest) return;
    setError('');
    setPreview(null);
    try {
      setPreview(simulatePrepayment(latest.schedule, date, Number(amount)));
      intent.current = crypto.randomUUID();
    } catch (err) {
      setError(err instanceof Error ? err.message : message(err));
    }
  }

  async function save() {
    if (!latest || !preview || !intent.current) return;
    setBusy(true);
    setError('');
    try {
      const rows = await request<SamplePrepaymentRevision[]>(apiBase, path, {
        expectedVersion: latest.version, clientRequestId: intent.current, date: preview.payment.date, amount: preview.payment.amount,
      });
      setHistory(rows);
      setPreview(null);
      setAmount('');
      intent.current = null;
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="repayment-schedule">
      <summary>Mô phỏng trả trước một phần</summary>
      <p>Mô phỏng trên lịch đã ghi nhận khi bắt đầu. Việc lưu chỉ tạo phiên bản lịch mô phỏng trong app.</p>
      <button type="button" className="secondary" disabled={busy} onClick={() => void load()}>
        {latest ? 'Tải lại lịch mô phỏng' : 'Mở lịch mô phỏng'}
      </button>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {latest && (
        <>
          <form onSubmit={(event) => { event.preventDefault(); calculate(); }}>
            <label>Ngày trả thêm
              <input type="date" min={latest.schedule.asOf} required value={date} disabled={busy}
                onChange={(event) => { setDate(event.target.value); setPreview(null); }} />
            </label>
            <label>Số tiền trả thêm (tVND)
              <input type="number" min={1} step={1} required value={amount} disabled={busy}
                onChange={(event) => { setAmount(event.target.value); setPreview(null); }} />
            </label>
            <button type="submit" disabled={busy}>Xem cách chia tiền</button>
          </form>
          {preview && (
            <div className="note">
              <ul>{allocationLabels.map(([part, label]) => (
                <li key={part}>{label} <strong>{money.format(preview.payment.allocation[part])} tVND</strong></li>
              ))}</ul>
              <p>Dư gốc sau khi trả thêm <strong>{money.format(prepaymentPrincipal(preview.schedule.installments))} tVND</strong></p>
              <Schedule schedule={preview.schedule} label="Lịch dự kiến nếu trả thêm" />
              <button type="button" disabled={busy} onClick={() => void save()}>Lưu lịch mô phỏng</button>
            </div>
          )}
          {history.map(({ version, schedule, payment }) => (
            <details key={version} className="note">
              <summary>{version === 0 ? 'Lịch ban đầu' : `Lịch sau lần trả thêm ${version}`}</summary>
              {payment && <p>{payment.date.split('-').reverse().join('/')} · Đã ghi nhận mô phỏng {money.format(payment.amount)} tVND</p>}
              <Schedule schedule={schedule} label={version === 0 ? 'Lịch trả nợ ban đầu' : `Lịch mô phỏng phiên bản ${version}`} />
            </details>
          ))}
        </>
      )}
    </details>
  );
}
