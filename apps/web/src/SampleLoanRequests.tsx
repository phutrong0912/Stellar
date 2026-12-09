import { useEffect, useRef, useState } from 'react';
import { sampleLoanPurposes, type SampleLoanOverview, type SampleLoanPurpose, type SampleLoanRequest } from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const route = '/loan-requests';
const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const purposeLabels: Record<SampleLoanPurpose, string> = {
  LIVING_EXPENSES: 'Chi phí sinh hoạt', WORK_EXPENSES: 'Chi phí công việc', BUSINESS_EXPENSES: 'Chi phí kinh doanh',
};
const statusLabels = {
  DRAFT: 'Bản nháp', OPEN_FOR_FUNDING: 'Chờ cấp vốn', RESERVED: 'Đang giữ chỗ',
  FUNDED: 'Đã khóa vốn mẫu', REFUND_PENDING: 'Chờ hoàn vốn', REFUNDED: 'Đã hoàn vốn mẫu',
  CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn',
};

function Details({ item }: { item: SampleLoanRequest }) {
  return (
    <>
      <p><strong>{money.format(item.principal)} tVND</strong> · {item.termMonths} tháng · {item.annualRateBps / 100}%/năm</p>
      <p>{purposeLabels[item.purpose]} <span className={item.status === 'FUNDED' || item.status === 'REFUNDED' ? 'pill pill-ok' : 'pill pill-neutral'}>{statusLabels[item.status]}</span></p>
      {item.fundingDeadline && <p>Hạn cấp vốn <time dateTime={item.fundingDeadline}>{date.format(new Date(item.fundingDeadline))}</time></p>}
      {item.funding && (
        <p>
          {item.funding.refundedAt ? 'Đã hoàn ' : item.status === 'REFUND_PENDING' ? 'Chờ hoàn ' : 'Đang khóa '}
          <strong>{money.format(item.funding.principal)} tVND</strong>
          {item.status !== 'REFUND_PENDING' && <>
            {item.funding.refundedAt ? ' · Hoàn lúc ' : ' · Hạn xác nhận nhận tiền '}
            <time dateTime={item.funding.refundedAt ?? item.funding.confirmationDeadline}>
              {date.format(new Date(item.funding.refundedAt ?? item.funding.confirmationDeadline))}
            </time>
          </>}
        </p>
      )}
      {item.reservationDeadline && <p>
        {item.isReservedByMe ? 'Bạn giữ chỗ đến' : 'Hạn giữ chỗ'}{' '}
        <time dateTime={item.reservationDeadline}>{date.format(new Date(item.reservationDeadline))}</time>
      </p>}
    </>
  );
}

export function SampleLoanRequests({ apiBase, token }: { apiBase: string; token: string }) {
  const [overview, setOverview] = useState<SampleLoanOverview>();
  const [amount, setAmount] = useState('3000000');
  const [term, setTerm] = useState('3');
  const [purpose, setPurpose] = useState<SampleLoanPurpose>('LIVING_EXPENSES');
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pendingDraft = useRef<{ terms: string; id: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    request<SampleLoanOverview>(apiBase, route, token, undefined, controller.signal)
      .then(setOverview).catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase, token]);

  async function act(action?: { path: string; body: object }) {
    setBusy(true);
    setError('');
    try {
      if (action) await request<SampleLoanRequest>(apiBase, action.path, token, action.body);
      setOverview(await request<SampleLoanOverview>(apiBase, route, token));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function createDraft() {
    const principal = Number(amount);
    if (!/^\d+$/.test(amount.trim()) || !Number.isSafeInteger(principal) || principal < 500_000 || principal % 1_000 !== 0) {
      setError('Nhập số tiền từ 500.000 tVND và theo bước 1.000 tVND.');
      return;
    }
    const fields = { principal, termMonths: Number(term), purpose };
    const key = JSON.stringify(fields);
    if (pendingDraft.current?.terms !== key) pendingDraft.current = { terms: key, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      await request<SampleLoanRequest>(apiBase, route, token, { ...fields, clientRequestId: pendingDraft.current.id });
      setOverview(await request<SampleLoanOverview>(apiBase, route, token));
      pendingDraft.current = null;
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sample-loans" aria-label="Yêu cầu vay mẫu">
      <p>Để thử cấp vốn cho một hồ sơ khác, mở một cửa sổ ẩn danh hoặc hồ sơ trình duyệt khác và dùng người vay mẫu khác. Các thời hạn hiển thị theo giờ Việt Nam.</p>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      <div className="loan-toolbar">
        {overview && <p role="status">Số dư vốn mẫu có thể dùng <strong>{money.format(overview.availableSampleFunds)} tVND</strong></p>}
        <button className="secondary" type="button" disabled={busy} onClick={() => void act()}>Tải lại yêu cầu vay</button>
      </div>
      {!overview && !error && <p role="status">Đang tải yêu cầu vay mẫu…</p>}
      {overview && <h3>Người vay · Yêu cầu của bạn</h3>}
      {overview?.canPublish ? (
        <form className="loan-draft-form" onSubmit={(event) => { event.preventDefault(); void createDraft(); }}>
          <label>Số tiền vay mẫu (tVND)<input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label>Kỳ hạn vay mẫu
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} tháng</option>)}
            </select>
          </label>
          <label>Mục đích vay mẫu
            <select value={purpose} onChange={(e) => setPurpose(e.target.value as SampleLoanPurpose)}>
              {sampleLoanPurposes.map((key) => <option key={key} value={key}>{purposeLabels[key]}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy}>Lưu bản nháp</button>
        </form>
      ) : overview && <p>Hồ sơ này chưa có chứng nhận mẫu còn hạn để đăng vay.</p>}
      {overview?.mine.map((item) => (
        <article key={item.id} className="note">
          <Details item={item} />
          {item.status === 'DRAFT' && overview.canPublish && (
            <>
              <label className="sample-loan-confirm">
                <input type="checkbox" checked={confirmed.includes(item.id)} onChange={(event) =>
                  setConfirmed((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
                }/>
                Tôi đồng ý điều khoản trên
              </label>
              <button type="button" disabled={busy || !confirmed.includes(item.id)} onClick={() => void act({
                path: `${route}/${item.id}/publish`, body: { expectedVersion: item.version, confirmTerms: true },
              })}>Đăng yêu cầu</button>
            </>
          )}
          {(item.status === 'DRAFT' || item.status === 'OPEN_FOR_FUNDING' || item.status === 'RESERVED' || item.status === 'FUNDED') && (
            <button className="secondary" type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/cancel`, body: { expectedVersion: item.version },
            })}>{item.status === 'FUNDED' ? 'Hủy và yêu cầu hoàn vốn' : 'Hủy yêu cầu'}</button>
          )}
        </article>
      ))}
      {overview && <h3>Người cấp vốn · Yêu cầu đã đăng</h3>}
      {overview?.marketplace.length === 0 && <p>Chưa có yêu cầu nào.</p>}
      {overview?.marketplace.map((item) => (
        <article key={item.id} className="note">
          <p>{item.borrower}</p>
          <Details item={item} />
          {item.belongsToMyIdentity && <p>Đây là yêu cầu của bạn.</p>}
          {item.status === 'RESERVED' && item.isReservedByMe && (
            <>
              <label className="sample-loan-confirm">
                <input type="checkbox" checked={confirmed.includes(item.id)} onChange={(event) =>
                  setConfirmed((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
                }/>
                Tôi xác nhận điều khoản và đồng ý khóa đủ vốn mẫu
              </label>
              <button type="button" disabled={busy || !confirmed.includes(item.id) || overview.availableSampleFunds < item.principal}
                onClick={() => void act({
                  path: `${route}/${item.id}/fund`, body: { expectedVersion: item.version, principal: item.principal, confirmTerms: true },
                })}>Khóa đủ vốn mẫu</button>
              {overview.availableSampleFunds < item.principal && <p>Số dư mẫu không đủ.</p>}
            </>
          )}
          {item.status === 'OPEN_FOR_FUNDING' && !item.belongsToMyIdentity && (
            <button type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/reserve`, body: { expectedVersion: item.version },
            })}>Giữ chỗ</button>
          )}
        </article>
      ))}
      {!!overview?.lending.length && <h3>Khoản bạn đã cấp vốn mẫu</h3>}
      {overview?.lending.map((item) => (
        <article key={item.id} className="note">
          <p>{item.borrower}</p>
          <Details item={item} />
          {item.status === 'REFUND_PENDING' && (
            <button type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/refund`, body: { expectedVersion: item.version },
            })}>Nhận hoàn vốn mẫu</button>
          )}
        </article>
      ))}
    </section>
  );
}
