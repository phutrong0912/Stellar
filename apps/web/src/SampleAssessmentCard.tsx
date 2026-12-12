import { useEffect, useState } from 'react';
import type { SampleCase, TestnetReputationStatus } from '@stellar-p2p/shared';
import { WorkspaceCover } from './WorkspaceCover.js';
import { message, request } from './sampleApi.js';

const money = new Intl.NumberFormat('vi-VN');
const percentage = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 });

export function SampleAssessmentCard({ record, apiBase }: { record: SampleCase | null; apiBase: string }) {
  const result = record?.assessment;
  const repayment = result?.repaymentHistory;
  const [credential, setCredential] = useState<TestnetReputationStatus | null>(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const verifiedId = record?.status === 'VERIFIED' ? record.id : null;

  useEffect(() => {
    setCredential(null);
    setError('');
    if (!verifiedId) return;
    const controller = new AbortController();
    request<TestnetReputationStatus | null>(apiBase, '/case/reputation', undefined, controller.signal)
      .then(setCredential)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase, verifiedId, record?.version, result?.score, repayment?.due, repayment?.overdueDays]);

  async function sync() {
    setSyncing(true);
    setError('');
    try {
      setCredential(await request<TestnetReputationStatus>(apiBase, '/case/reputation/sync', {}));
    } catch (err) {
      setError(message(err));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section id="ket-qua" className="card sample-intake assessment-card" tabIndex={-1} aria-labelledby="assessment-title">
      <WorkspaceCover id="assessment-title" title="Kết quả tín nhiệm" image="credit">
        Xem điểm, hạng và các dữ liệu đã được đối chiếu.
      </WorkspaceCover>
      {result ? (
        <>
          <div className="assessment-score">
            <div role="status">
              <strong>{result.score}<small>/100</small></strong>
              <span>Điểm tín nhiệm</span>
            </div>
            <span className="assessment-grade">Hạng {result.grade}</span>
            <progress value={result.score} max={100} aria-label="Điểm tín nhiệm trên 100" />
          </div>
          <p>Điểm dựa trên chứng từ đã duyệt và lịch sử trả nợ đã đối soát. Hạn mức được tính theo dòng tiền còn lại, kỳ hạn và hạng tín nhiệm.</p>
          {credential && (
            <div className="note credit-attestation">
              <strong>Chứng thực tín nhiệm Stellar Testnet</strong>{' '}
              {credential.state === 'CONFIRMED' ? (
                <a href={`https://stellar.expert/explorer/testnet/contract/${credential.contractId}`} target="_blank" rel="noreferrer">
                  Xem hợp đồng · phiên bản {credential.version}
                </a>
              ) : (
                <button type="button" onClick={() => void sync()} disabled={syncing}>
                  {syncing ? 'Đang xác nhận trên Stellar…' : 'Đồng bộ chứng thực'}
                </button>
              )}
            </div>
          )}
          {verifiedId && error && <p className="pill pill-warn" role="status">{error}</p>}
          {repayment && (
            <p>Lịch sử trên nền tảng ghi nhận <strong>{repayment.onTime}/{repayment.due} kỳ đúng hạn</strong>.</p>
          )}
          {!!repayment?.overdueDays && (
            <p className="pill pill-err">Kỳ quá hạn lâu nhất đã trễ {repayment.overdueDays} ngày. Bạn cần trả các kỳ quá hạn trước khi vay tiếp.</p>
          )}
          <details>
            <summary>Tiền thực nhận và cách chấm điểm</summary>
            <p>{result.note}</p>
            <p>Tỷ lệ xác minh nguồn thu trong {result.months.length} tháng <strong>{percentage.format(result.incomeVerificationBps / 10_000)}</strong></p>
            <p>Số tháng hoạt động hoặc làm việc <strong>{result.operatingMonths}</strong> · Nợ mỗi tháng <strong>{money.format(result.existingMonthlyDebt)} tVND</strong></p>
            <div className="loan-quote-table" role="region" aria-label="Các tháng đã đối chiếu" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Tháng</th><th scope="col">Khai báo</th><th scope="col">Đã xác minh</th><th scope="col">Tỷ lệ</th><th scope="col">Chi phí đã đối chiếu</th></tr></thead>
                <tbody>{result.months.map((row) => (
                  <tr key={row.month}>
                    <th scope="row">{row.month}</th><td>{money.format(row.declared)} tVND</td><td>{money.format(row.received)} tVND</td>
                    <td>{row.ratioBps === null ? '—' : percentage.format(row.ratioBps / 10_000)}</td><td>{money.format(row.costs)} tVND</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <ul className="score-breakdown-list">
              {result.components.map((item) => {
                const ratio = item.maximum > 0 ? Math.min(100, Math.round((item.points / item.maximum) * 100)) : 0;
                const tone = ratio >= 80 ? 'high' : ratio >= 50 ? 'mid' : ratio > 0 ? 'low' : 'zero';
                return (
                  <li key={item.label} className="score-breakdown-item">
                    <div className="score-breakdown-head">
                      <span>{item.label}</span>
                      <strong className="mono">{item.points}/{item.maximum}</strong>
                    </div>
                    <div className="score-bar-track" aria-hidden="true">
                      <span className={`score-bar-fill tone-${tone}`} style={{ width: `${ratio}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
          {result.grade === 'A' && !repayment?.overdueDays && <a className="action-link" href="#yeu-cau-vay">Tính hạn mức và tạo yêu cầu vay</a>}
        </>
      ) : (
        <p>{record?.status === 'VERIFIED'
          ? 'Hồ sơ này đã được duyệt ở bản trước. Chưa có kết quả theo bộ dữ liệu của demo hiện tại.'
          : 'Kết quả xuất hiện sau khi người duyệt xác minh đủ chứng từ của hồ sơ.'}</p>
      )}
    </section>
  );
}
