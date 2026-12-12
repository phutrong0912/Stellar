import { WorkspaceCover } from './WorkspaceCover.js';
import { useEffect, useState } from 'react';
import type { SampleReserveOverview } from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const route = '/review/reserve';
const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const showMonth = (month: string) => month.split('-').reverse().join('/');

export function SampleReserveFund({ apiBase }: { apiBase: string }) {
  const [overview, setOverview] = useState<SampleReserveOverview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request<SampleReserveOverview>(apiBase, route, undefined, controller.signal)
      .then(setOverview)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase]);

  async function update(action?: string) {
    setBusy(true);
    setError('');
    try {
      setOverview(await request<SampleReserveOverview>(apiBase, action ?? route, action ? {} : undefined));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const openClaims = overview?.claims.filter((claim) => claim.status !== 'PAID_SIMULATED');
  const initialBalance = 10_000_000;
  const capacityPct = overview ? Math.min(100, Math.max(0, Math.round((overview.balance / initialBalance) * 100))) : 0;
  return (
    <section className="card sample-intake" aria-labelledby="reserve-title">
      <WorkspaceCover id="reserve-title" title="Quỹ dự phòng mô phỏng" image="calculator">
        Quản trị quỹ bù lỗ cho các khoản đã xác nhận vỡ nợ theo đợt tháng.
      </WorkspaceCover>
      <div className="sample-case">
        <div className="loan-toolbar">
          <span className="pill pill-neutral">Tối đa 30% dư gốc chưa thu hồi</span>
          <button className="secondary" type="button" disabled={busy} onClick={() => void update()}>Tải lại quỹ</button>
        </div>
        {error && <p role="alert" className="pill pill-err">{error}</p>}
        {!overview && !error && <p role="status">Đang tải quỹ…</p>}
        {overview && (
          <>
            <div className="wallet-balance-grid" role="status">
              <div className="service-status">
                <span>Số dư quỹ hiện tại</span>
                <strong className="wallet-balance-value">{money.format(overview.balance)} tVND</strong>
                <div className="score-bar-track" aria-hidden="true">
                  <span className={`score-bar-fill ${capacityPct >= 50 ? 'tone-high' : capacityPct >= 20 ? 'tone-low' : 'tone-zero'}`} style={{ width: `${capacityPct}%` }} />
                </div>
              </div>
              <div className="service-status">
                <span>Khoản chờ duyệt / chờ chi</span>
                <strong className="wallet-balance-value">{openClaims?.length ?? 0} khoản</strong>
              </div>
              <div className="service-status">
                <span>Đợt chi đã thực hiện</span>
                <strong className="wallet-balance-value">{overview.batches.length} đợt</strong>
              </div>
            </div>
            <h3>Duyệt hỗ trợ</h3>
            <p>Chỉ xét khoản đã xác nhận vỡ nợ. Mức hỗ trợ tối đa là 30% dư gốc chưa thu hồi.</p>
            {openClaims?.length === 0 && (
              <div className="note"><p>Chưa có khoản chờ xử lý.</p></div>
            )}
            {openClaims?.map((claim) => (
              <article className="note" key={claim.requestId}>
                <p><strong>{claim.borrower}</strong> · Mã {claim.requestId.slice(0, 8)}</p>
                <p>Dư gốc ghi nhận {money.format(claim.outstandingPrincipal)} tVND · Hỗ trợ tối đa {money.format(claim.maximumSupport)} tVND</p>
                {claim.status === 'PENDING_REVIEW' ? (
                  <button type="button" disabled={busy} onClick={() => void update(`${route}/claims/${claim.requestId}/approve`)}>Duyệt chi mô phỏng</button>
                ) : (
                  <p>Đã duyệt bởi {claim.approvedBy} · Đợt {showMonth(claim.approvedMonth!)}</p>
                )}
              </article>
            ))}
            <h3>Chi theo tháng</h3>
            {overview.nextMonth ? (
              <button type="button" disabled={busy} onClick={() => void update(`${route}/batches/${overview.nextMonth}/pay`)}>
                Thực hiện chi mô phỏng đợt {showMonth(overview.nextMonth)}
              </button>
            ) : <p>Chưa có đợt đã chốt. Đợt tháng chốt lúc 00:00 ngày đầu tháng sau theo giờ Việt Nam.</p>}
            <h3>Lịch sử chi</h3>
            {overview.batches.length === 0 && <p>Chưa có đợt chi mô phỏng.</p>}
            {overview.batches.map((batch) => (
              <details className="note" key={batch.month}>
                <summary>Đợt {showMonth(batch.month)} · Đã chi {money.format(batch.balanceBefore - batch.balanceAfter)} tVND</summary>
                <p>{batch.paidBy} · <time dateTime={batch.paidAt}>{date.format(new Date(batch.paidAt))}</time> · Số dư sau chi {money.format(batch.balanceAfter)} tVND</p>
                <ul>{batch.claims.map((claim) => (
                  <li key={claim.requestId}>{claim.borrower} · Mã {claim.requestId.slice(0, 8)} · Dư gốc xét chi {money.format(claim.principalAtPayout)} tVND · Chi {money.format(claim.paidAmount)} tVND</li>
                ))}</ul>
              </details>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
