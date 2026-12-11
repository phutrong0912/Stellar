import { WorkspaceCover } from './WorkspaceCover.js';
import { useRef, useState } from 'react';
import type {
  RestructureHistoryEntry, RestructureInstallment, RestructureKind, RestructureRole, SampleRestructureLoan,
  SampleRestructureProposal,
} from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const route = '/restructures';
const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const dateOnly = (value: string) => value.split('-').reverse().join('/');
const kinds = { DEFER: 'Dời ngày trả', EXTEND: 'Kéo dài kỳ hạn', REDISTRIBUTE: 'Điều chỉnh số tiền từng kỳ' };

function Schedule({ rows, label }: { rows: RestructureInstallment[]; label: string }) {
  return (
    <div className="loan-quote-table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr><th scope="col">Ngày trả</th><th scope="col">Gốc (tVND)</th><th scope="col">Lãi (tVND)</th><th scope="col">Tổng (tVND)</th></tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row.dueDate}><th scope="row">{dateOnly(row.dueDate)}</th><td>{money.format(row.principal)}</td>
            <td>{money.format(row.interest)}</td><td>{money.format(row.principal + row.interest)}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function OverdueHistory({ rows }: { rows: RestructureHistoryEntry[] }) {
  const overdue = rows.filter((row) => row.overdueDays > 0);
  return overdue.length ? (
    <ul>{overdue.map((row) => (
      <li key={row.number}>Kỳ {row.number}, hạn {dateOnly(row.dueDate)} · Trễ {row.overdueDays} ngày
        {row.paidAt && <> · Đã trả {date.format(new Date(row.paidAt))}</>}
      </li>
    ))}</ul>
  ) : <p>Chưa ghi nhận kỳ trả trễ.</p>;
}

function ProposalForm({ loan, busy, onPropose }: {
  loan: SampleRestructureLoan;
  busy: boolean;
  onPropose: (input: { clientRequestId: string; kind: RestructureKind; note: string; installments: RestructureInstallment[] }) => void;
}) {
  const [kind, setKind] = useState<RestructureKind>('DEFER');
  const [rows, setRows] = useState(loan.currentSchedule);
  const [note, setNote] = useState('');
  const intent = useRef<{ payload: string; id: string } | null>(null);
  const total = (key: 'principal' | 'interest') => loan.currentSchedule.reduce((sum, row) => sum + row[key], 0);

  function changeKind(value: RestructureKind) {
    setKind(value);
    setRows(value === 'EXTEND' ? [...loan.currentSchedule, { dueDate: '', principal: 0, interest: 0 }] : loan.currentSchedule);
  }

  function splitAmounts() {
    setRows(rows.map((row, index) => {
      const share = (key: 'principal' | 'interest') => Math.floor(total(key) / rows.length) + (index < total(key) % rows.length ? 1 : 0);
      return { ...row, principal: share('principal'), interest: share('interest') };
    }));
  }

  function edit(index: number, change: Partial<RestructureInstallment>) {
    setRows((current) => current.map((row, position) => position === index ? { ...row, ...change } : row));
  }

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const input = { kind, note, installments: rows };
      const payload = JSON.stringify(input);
      if (intent.current?.payload !== payload) intent.current = { payload, id: crypto.randomUUID() };
      onPropose({ ...input, clientRequestId: intent.current.id });
    }}>
      <label>Phương án cơ cấu
        <select value={kind} disabled={busy} onChange={(event) => changeKind(event.target.value as RestructureKind)}>
          {Object.entries(kinds).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <p>Dư gốc {money.format(total('principal'))} tVND · Lãi còn lại theo lịch {money.format(total('interest'))} tVND</p>
      {rows.map((row, index) => (
        <fieldset key={index}>
          <legend>Kỳ đề xuất {index + 1}</legend>
          <label>Ngày trả <input type="date" min={loan.calendarDate} value={row.dueDate} required
            disabled={busy} onChange={(event) => edit(index, { dueDate: event.target.value })} /></label>
          <label>Gốc (tVND) <input type="number" min={0} step={1} value={row.principal} required
            disabled={busy} readOnly={kind === 'DEFER'} onChange={(event) => edit(index, { principal: Number(event.target.value) })} /></label>
          <label>Lãi (tVND) <input type="number" min={0} step={1} value={row.interest} required
            disabled={busy} readOnly={kind === 'DEFER'} onChange={(event) => edit(index, { interest: Number(event.target.value) })} /></label>
        </fieldset>
      ))}
      {kind === 'EXTEND' && (
        <button type="button" className="secondary" disabled={busy}
          onClick={() => setRows((current) => [...current, { dueDate: '', principal: 0, interest: 0 }])}>Thêm kỳ trả</button>
      )}
      {kind === 'EXTEND' && rows.length > loan.currentSchedule.length + 1 && (
        <button type="button" className="secondary" disabled={busy} onClick={() => setRows((current) => current.slice(0, -1))}>Bỏ kỳ cuối</button>
      )}
      {kind !== 'DEFER' && <button type="button" className="secondary" disabled={busy} onClick={splitAmounts}>Chia đều gốc và lãi</button>}
      <label>Lý do đề xuất <textarea required maxLength={500} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} /></label>
      <button type="submit" disabled={busy || !note.trim()}>Gửi đề xuất</button>
    </form>
  );
}

function Proposal({ item, role, busy, onConfirm }: {
  item: SampleRestructureProposal; role: RestructureRole; busy: boolean; onConfirm: () => void;
}) {
  const confirmations = { BORROWER: item.borrowerConfirmedAt, LENDER: item.lenderConfirmedAt, RISK_MANAGER: item.managerConfirmedAt };
  return (
    <details className="note">
      <summary>{kinds[item.kind]} · {item.status === 'APPLIED_SIMULATED' ? 'Đã áp dụng trong mô phỏng'
        : item.status === 'STALE' ? 'Cần đề xuất mới' : 'Chờ xác nhận'}</summary>
      <p>{date.format(new Date(item.proposedAt))} · {item.note}</p>
      <p>Lịch trước đề xuất</p><Schedule rows={item.previousSchedule} label="Lịch trước đề xuất" />
      <p>Lịch đề xuất</p><Schedule rows={item.proposedSchedule} label="Lịch đề xuất" />
      <p>Lịch sử quá hạn khi {item.historyAtApplication ? 'áp dụng' : 'gửi đề xuất'}</p>
      <OverdueHistory rows={item.historyAtApplication ?? item.historyAtProposal} />
      <ul>
        <li>Người vay · {confirmations.BORROWER ? date.format(new Date(confirmations.BORROWER)) : 'Chờ xác nhận'}</li>
        <li>Người cho vay · {confirmations.LENDER ? date.format(new Date(confirmations.LENDER)) : 'Chờ xác nhận'}</li>
        <li>Quản lý rủi ro · {confirmations.RISK_MANAGER ? date.format(new Date(confirmations.RISK_MANAGER)) : 'Chờ xác nhận'}</li>
      </ul>
      {item.status === 'PENDING' && !confirmations[role] && <button type="button" disabled={busy} onClick={onConfirm}>Xác nhận lịch đề xuất</button>}
    </details>
  );
}

export function SampleRestructuring({ apiBase, role }: { apiBase: string; role: RestructureRole }) {
  const [loans, setLoans] = useState<SampleRestructureLoan[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh(action?: string, body?: object) {
    setBusy(true);
    setError('');
    try {
      if (action) await request(apiBase, action, body);
      setLoans(await request<SampleRestructureLoan[]>(apiBase, route));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="co-cau-no" className="card sample-intake" aria-labelledby="restructure-title">
      <WorkspaceCover id="restructure-title" title="Cơ cấu nợ mô phỏng" image="calculator" />
      <p>Người vay, người cho vay và quản lý rủi ro cùng xác nhận thì lịch mới mới được áp dụng trong mô phỏng.</p>
      <button type="button" className="secondary" disabled={busy} onClick={() => void refresh()}>{loans ? 'Tải lại cơ cấu nợ' : 'Mở cơ cấu nợ'}</button>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {loans?.length === 0 && <p>Chưa có khoản vay hoặc đề xuất cần xem.</p>}
      <div className="sample-case">
        {loans?.map((loan) => (
          <details className="note" key={loan.id}>
            <summary>{loan.borrower} · Khoản {loan.id.slice(0, 8)}</summary>
            <p>Lịch còn lại đang áp dụng trong mô phỏng · {loan.overdueDays ? `Kỳ trễ lâu nhất ${loan.overdueDays} ngày` : 'Chưa có kỳ quá hạn'}</p>
            <Schedule rows={loan.currentSchedule} label="Lịch mô phỏng hiện tại" />
            <details><summary>Lịch ban đầu và quá hạn đã ghi nhận</summary>
              <Schedule rows={loan.originalHistory} label="Lịch ban đầu" />
              <OverdueHistory rows={loan.originalHistory} />
            </details>
            {loan.proposals.map((item) => <Proposal key={item.id} item={item} role={role} busy={busy}
              onConfirm={() => void refresh(`${route}/${item.id}/confirm`, {})} />)}
            {loan.canPropose && <ProposalForm loan={loan} busy={busy}
              onPropose={(body) => void refresh(`${route}/${loan.id}/propose`, body)} />}
          </details>
        ))}
      </div>
    </section>
  );
}
