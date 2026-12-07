import { useEffect, useMemo, useState } from 'react';
import {
  buildEqualInstallmentSchedule,
  decimalToSmallestUnit,
  DEFAULT_TEST_POLICY,
  evaluateCreditScore,
  formatSmallestUnit,
  type ReadyResponse,
  type StellarConfigResponse,
  type VerifiedEvidenceInput,
} from '@stellar-p2p/shared';

import { SampleOnboarding } from './SampleOnboarding.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3001';

const SAMPLE_EVIDENCES: VerifiedEvidenceInput[] = [
  {
    id: 'bill-elec-1',
    sourceType: 'ELECTRICITY',
    obligationFingerprint: 'evn-2026-08',
    dueAt: '2026-08-15T00:00:00Z',
    paidAt: '2026-08-12T00:00:00Z',
    verificationStatus: 'VERIFIED',
    consentActive: true,
  },
  {
    id: 'bill-water-1',
    sourceType: 'WATER',
    obligationFingerprint: 'sawaco-2026-09',
    dueAt: '2026-09-15T00:00:00Z',
    paidAt: '2026-09-14T00:00:00Z',
    verificationStatus: 'VERIFIED',
    consentActive: true,
  },
  {
    id: 'bill-tuition-1',
    sourceType: 'TUITION',
    obligationFingerprint: 'uni-hk1-2026',
    dueAt: '2026-09-20T00:00:00Z',
    paidAt: '2026-09-18T00:00:00Z',
    verificationStatus: 'VERIFIED',
    consentActive: true,
  },
];

export function App() {
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [config, setConfig] = useState<StellarConfigResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [principalInput, setPrincipalInput] = useState('50');
  const [ratePercent, setRatePercent] = useState('12');
  const [termDays, setTermDays] = useState('90');
  const [installmentCount, setInstallmentCount] = useState('3');
  const [verifiedCount, setVerifiedCount] = useState(3);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const [readyRes, configRes] = await Promise.all([
          fetch(`${API_BASE}/v1/health/ready`),
          fetch(`${API_BASE}/v1/config/stellar`),
        ]);
        const readyJson = (await readyRes.json()) as ReadyResponse;
        const configJson = (await configRes.json()) as StellarConfigResponse;
        if (active) {
          setReady(readyJson);
          setConfig(configJson);
          setApiError(null);
        }
      } catch (err) {
        if (active) {
          setApiError(
            err instanceof Error ? err.message : 'Không kết nối được tới API cục bộ'
          );
        }
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const scheduleResult = useMemo(() => {
    try {
      const principal = decimalToSmallestUnit(principalInput);
      const rateBps = Math.round(Number(ratePercent) * 100);
      const days = Number.parseInt(termDays, 10);
      const count = Number.parseInt(installmentCount, 10);
      return {
        data: buildEqualInstallmentSchedule({
          principal,
          rateBps,
          termDays: days,
          installmentCount: count,
        }),
        error: null,
      };
    } catch (err) {
      return {
        data: null,
        error: err instanceof Error ? err.message : 'Tham số chưa hợp lệ',
      };
    }
  }, [principalInput, ratePercent, termDays, installmentCount]);

  const scoringDemo = useMemo(() => {
    const subset = SAMPLE_EVIDENCES.slice(0, verifiedCount);
    return evaluateCreditScore(subset, DEFAULT_TEST_POLICY);
  }, [verifiedCount]);

  return (
    <main className="container">
      <header className="header">
        <h1>Nền tảng P2P Micro Lending — Stellar Testnet</h1>
        <p>
          Chuyển hóa lịch sử thanh toán điện, nước, học phí thành Điểm tín nhiệm On-chain
          (SBT) và giải ngân tự động qua Soroban Escrow.
        </p>
        <span className="badge">Non-custodial · Hybrid Off-chain/On-chain · Zero-Docker Dev</span>
      </header>

      <SampleOnboarding apiBase={API_BASE} />

      <section className="grid">
        <div className="card">
          <h2>1. Trạng thái hệ thống (P01)</h2>
          {apiError ? (
            <p className="pill pill-err">API chưa sẵn sàng: {apiError}</p>
          ) : !ready ? (
            <p>Đang kiểm tra kết nối...</p>
          ) : (
            <div>
              <div className="status-row">
                <span>Cơ sở dữ liệu SQLite (Prisma)</span>
                <span className={`pill ${ready.checks.database.ok ? 'pill-ok' : 'pill-err'}`}>
                  {ready.checks.database.ok ? 'Kết nối tốt' : 'Lỗi DB'}
                </span>
              </div>
              <div className="status-row">
                <span>Stellar Testnet RPC</span>
                <span className={`pill ${ready.checks.stellarRpc.ok ? 'pill-ok' : 'pill-warn'}`}>
                  {ready.checks.stellarRpc.ok
                    ? `Ledger #${ready.checks.stellarRpc.latestLedger ?? '-'}`
                    : ready.checks.stellarRpc.error ?? 'Chưa kết nối'}
                </span>
              </div>
              <div className="status-row">
                <span>Mạng giao dịch</span>
                <span className="mono">{config?.network ?? 'TESTNET'}</span>
              </div>
              <div className="status-row">
                <span>Tài sản thử nghiệm</span>
                <span className="mono">
                  {config?.assetCode ?? 'USDC'} ({config?.decimals ?? 7} số lẻ)
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2>2. Thử nghiệm Chấm điểm Tín nhiệm (Fintech)</h2>
          <label>
            Số hóa đơn điện/nước/học phí đã xác minh ({verifiedCount}/3):
            <input
              type="range"
              min={0}
              max={3}
              value={verifiedCount}
              onChange={(e) => setVerifiedCount(Number(e.target.value))}
            />
          </label>
          <div style={{ marginTop: 12 }}>
            <div className="status-row">
              <span>Trạng thái</span>
              <span
                className={`pill ${
                  scoringDemo.outcome === 'ELIGIBLE' ? 'pill-ok' : 'pill-warn'
                }`}
              >
                {scoringDemo.outcome}
              </span>
            </div>
            <div className="status-row">
              <span>Điểm / Hạng SBT</span>
              <strong>
                {scoringDemo.score ?? 'Chưa cấp'} ({scoringDemo.band})
              </strong>
            </div>
            <div className="status-row">
              <span>Hạn mức vay tối đa</span>
              <span className="mono">
                {scoringDemo.maxAmount
                  ? `${formatSmallestUnit(scoringDemo.maxAmount)} USDC`
                  : 'Bị chặn (thiếu bằng chứng)'}
              </span>
            </div>
            <div className="status-row">
              <span>Mã lý do</span>
              <span className="mono">{scoringDemo.reasonCodes.join(', ')}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 24 }}>
        <h2>3. Mô phỏng Lãi đơn & Lịch trả nợ (Khớp số nguyên Soroban)</h2>
        <div className="form-grid">
          <label>
            Số tiền vay (USDC)
            <input
              value={principalInput}
              onChange={(e) => setPrincipalInput(e.target.value)}
            />
          </label>
          <label>
            Lãi suất (%/năm)
            <input
              value={ratePercent}
              onChange={(e) => setRatePercent(e.target.value)}
            />
          </label>
          <label>
            Thời hạn (ngày)
            <input
              value={termDays}
              onChange={(e) => setTermDays(e.target.value)}
            />
          </label>
          <label>
            Số kỳ trả
            <input
              value={installmentCount}
              onChange={(e) => setInstallmentCount(e.target.value)}
            />
          </label>
        </div>

        {scheduleResult.error ? (
          <p className="pill pill-err">{scheduleResult.error}</p>
        ) : (
          scheduleResult.data && (
            <>
              <div className="note">
                Tổng lãi cố định:{' '}
                <strong>{formatSmallestUnit(scheduleResult.data.totalInterest)} USDC</strong> ·
                Tổng phải trả:{' '}
                <strong>{formatSmallestUnit(scheduleResult.data.totalRepayable)} USDC</strong>{' '}
                (Đơn vị nhỏ nhất: <span className="mono">{scheduleResult.data.totalRepayable}</span>)
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Kỳ</th>
                    <th>Ngày thứ</th>
                    <th>Gốc (USDC)</th>
                    <th>Lãi (USDC)</th>
                    <th>Tổng kỳ (USDC)</th>
                  </tr>
                </thead>
                <tbody>
                  {scheduleResult.data.installments.map((item) => (
                    <tr key={item.ordinal}>
                      <td>Kỳ {item.ordinal}</td>
                      <td>Ngày {item.offsetDays}</td>
                      <td className="mono">{formatSmallestUnit(item.principalDue)}</td>
                      <td className="mono">{formatSmallestUnit(item.interestDue)}</td>
                      <td className="mono">
                        <strong>{formatSmallestUnit(item.totalDue)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )
        )}
      </section>

      <section className="card">
        <h2>4. Hướng dẫn nhanh cho thành viên mới</h2>
        <p style={{ margin: '0 0 8px' }}>
          • <strong>Nhóm Fintech:</strong> Toàn bộ công thức tính lãi, chia kỳ và chấm điểm nằm tại{' '}
          <span className="mono">packages/shared/src/</span>.
        </p>
        <p style={{ margin: '0 0 8px' }}>
          • <strong>Nhóm IT (Windows):</strong> Dữ liệu lưu trong{' '}
          <span className="mono">apps/api/prisma/dev.db</span>. Chạy{' '}
          <span className="mono">npm run db:studio</span> để xem bảng trên trình duyệt mà không cần
          cài Docker hay PostgreSQL.
        </p>
        <p style={{ margin: 0 }}>
          • <strong>Ví thử nghiệm:</strong> Cài Freighter trên trình duyệt, chuyển sang mạng{' '}
          <strong>Testnet</strong> và nhận XLM thử miễn phí từ Stellar Friendbot trước khi sang pha
          P03–P05.
        </p>
      </section>
    </main>
  );
}
