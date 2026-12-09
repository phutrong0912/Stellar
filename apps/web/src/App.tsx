import { useEffect, useState } from 'react';
import {
  type ReadyResponse,
  type StellarConfigResponse,
} from '@stellar-p2p/shared';

import { SampleOnboarding } from './SampleOnboarding.js';
import { TestCreditScore } from './TestCreditScore.js';
import { TestLoanQuote } from './TestLoanQuote.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3001';

export function App() {
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [config, setConfig] = useState<StellarConfigResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);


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

      </section>

      <TestCreditScore />

      <TestLoanQuote />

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
