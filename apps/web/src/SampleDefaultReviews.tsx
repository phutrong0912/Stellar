import { WorkspaceCover } from './WorkspaceCover.js';
import { useEffect, useState } from 'react';
import type { SampleDefaultReview } from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const route = '/review/defaults';

type StaffRole = 'REVIEWER' | 'RISK_MANAGER';

function DefaultDecisionForm({ apiBase, item, role, onSaved }: {
  apiBase: string;
  item: SampleDefaultReview;
  role: StaffRole;
  onSaved: (updated: SampleDefaultReview) => void;
}) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isManager = role === 'RISK_MANAGER';
  const ready = item.reconciliation === 'CHECKED' && !item.repaymentPending && (!isManager || item.review?.current);

  async function save() {
    setSaving(true);
    setError('');
    try {
      const common = { expectedVersion: item.version, note: note.trim() };
      const decision = isManager
        ? { ...common, action: 'CONFIRM', reviewedAt: item.review?.at }
        : { ...common, action: 'REVIEW' };
      const updated = await request<SampleDefaultReview>(apiBase, route + '/' + item.requestId + '/decisions', decision);
      onSaved(updated);
      setNote('');
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {isManager && !item.review?.current && <p>Cần kết quả thẩm định cho tình trạng dư nợ hiện tại.</p>}
      {item.repaymentPending && <p>Có giao dịch trả nợ đang chờ đối soát. Hãy tải lại hàng chờ sau khi giao dịch xử lý xong.</p>}
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      <label>{isManager ? 'Lý do xác nhận vỡ nợ' : 'Kết quả kiểm tra dư nợ, lịch sử trả và đối soát'}
        <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3} required disabled={saving} />
      </label>
      <button type="submit" disabled={!ready || saving || !note.trim()}>
        {isManager ? 'Xác nhận vỡ nợ' : 'Gửi quản lý rủi ro'}
      </button>
    </form>
  );
}

export function SampleDefaultReviews({ apiBase, role }: { apiBase: string; role: StaffRole }) {
  const [queue, setQueue] = useState<SampleDefaultReview[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    request<SampleDefaultReview[]>(apiBase, route, undefined, controller.signal)
      .then(setQueue)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase]);

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      setQueue(await request<SampleDefaultReview[]>(apiBase, route));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card sample-intake" aria-labelledby="default-review-title">
      <WorkspaceCover id="default-review-title" title="Xem xét nợ xấu" image="credit">
        Quy trình 2 lớp: Người duyệt thẩm định dư nợ quá hạn ≥ 91 ngày → Quản lý rủi ro xác nhận vỡ nợ.
      </WorkspaceCover>
      <div className="sample-case">
        <div className="loan-toolbar">
          <span className="pill pill-neutral">Ngưỡng xét nợ xấu: từ ngày quá hạn thứ 91 (giờ VN)</span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void refresh()}>Tải lại hàng chờ</button>
        </div>
        {error && <p role="alert" className="pill pill-err">{error}</p>}
        {!queue && !error && <p role="status">Đang tải hàng chờ…</p>}
        {queue?.length === 0 && (
          <div className="note"><p>Chưa có khoản nào cần xem xét. Các khoản đang trả đúng hạn hoặc quá hạn dưới 91 ngày không nằm trong hàng chờ này.</p></div>
        )}
        {queue?.map((item) => (
          <details className="note" key={item.requestId}>
            <summary>
              <strong>{item.borrower}</strong> · {item.status === 'DEFAULTED' ? 'Đã xác nhận vỡ nợ' : `Kỳ lâu nhất quá hạn ${item.overdueDays} ngày`} · Mã {item.requestId.slice(0, 8)}
            </summary>
            <p>Dư gốc <strong>{money.format(item.outstandingPrincipal)} TVND</strong> · Lãi theo lịch còn phải trả <strong>{money.format(item.outstandingInterest)} TVND</strong></p>
            <p>{item.reconciliation === 'CHECKED'
              ? 'Đã kiểm tra giao dịch trên Stellar trong lần tải này.'
              : 'Chưa đối soát lại được với Stellar. Đang hiển thị dữ liệu đã ghi nhận gần nhất.'}</p>
            <div className="loan-quote-table" role="region" aria-label="Lịch trả nợ cần thẩm định" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Kỳ</th><th scope="col">Ngày đến hạn</th><th scope="col">Gốc (TVND)</th><th scope="col">Lãi (TVND)</th><th scope="col">Thanh toán</th></tr></thead>
                <tbody>{item.installments.map((row) => (
                  <tr key={row.number}>
                    <th scope="row">{row.number}</th>
                    <td><time dateTime={row.dueDate}>{row.dueDate.split('-').reverse().join('/')}</time></td>
                    <td>{money.format(row.principal)}</td>
                    <td>{money.format(row.interest)}</td>
                    <td>
                      {row.paidAt
                        ? <>Đã trả <time dateTime={row.paidAt}>{date.format(new Date(row.paidAt))}</time></>
                        : row.overdueDays ? `Quá hạn ${row.overdueDays} ngày` : 'Chưa quá hạn'}
                      {row.transactionHash && <> · <a href={`https://stellar.expert/explorer/testnet/tx/${row.transactionHash}`} target="_blank" rel="noreferrer">Biên nhận</a></>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {item.review && (
              <p><strong>Thẩm định của {item.review.by}</strong> · {date.format(new Date(item.review.at))}. {item.review.note}</p>
            )}
            {item.confirmation ? (
              <>
                <p><strong>Xác nhận của {item.confirmation.by}</strong> · {date.format(new Date(item.confirmation.at))}. {item.confirmation.note}</p>
                <p>Tại thời điểm xác nhận, dư gốc {money.format(item.confirmation.principal)} TVND và kỳ lâu nhất quá hạn {item.confirmation.overdueDays} ngày.</p>
              </>
            ) : (
              <DefaultDecisionForm apiBase={apiBase} item={item} role={role}
                onSaved={(updated) => setQueue((current) => current?.map((entry) => entry.requestId === updated.requestId ? updated : entry))} />
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
