import { useEffect, useState } from 'react';
import {
  type ReadyResponse,
  type StellarConfigResponse,
} from '@stellar-p2p/shared';

import { SampleOnboarding } from './SampleOnboarding.js';
import { SampleLoanRequests } from './SampleLoanRequests.js';
import { TestCreditScore } from './TestCreditScore.js';
import { TestLoanQuote } from './TestLoanQuote.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3001';

export function App() {
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [config, setConfig] = useState<StellarConfigResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [verifiedSession, setVerifiedSession] = useState<string | null>(null);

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
    <main className="container" id="main-content">
      <header className="header">
        <span className="badge">Stellar · Bản mô phỏng</span>
        <h1>Vay ngang hàng dựa trên tín nhiệm</h1>
        <p>Thử nộp và xác minh hồ sơ, xem điểm tín nhiệm và hạn mức tham chiếu, rồi đăng yêu cầu vay hoặc cấp vốn mẫu.</p>
        <p className="demo-disclosure">Dùng hồ sơ giả lập và tVND (tiền mẫu) cho toàn bộ thao tác.</p>
      </header>

      <nav className="workflow-nav" aria-label="Các bước trải nghiệm">
        <ol>
          <li><a href="#ho-so">Hồ sơ</a></li>
          <li><a href="#cham-diem">Điểm tín nhiệm</a></li>
          <li><a href="#han-muc">Hạn mức và lịch trả</a></li>
          <li><a href="#yeu-cau-vay">Yêu cầu vay và cấp vốn</a></li>
        </ol>
      </nav>

      <SampleOnboarding apiBase={API_BASE} onVerifiedSession={setVerifiedSession} />
      <TestCreditScore />
      <TestLoanQuote />

      <section className="card sample-intake loan-workspace" id="yeu-cau-vay" tabIndex={-1} aria-labelledby="loan-workspace-title">
        <h2 id="loan-workspace-title">Yêu cầu vay và cấp vốn</h2>
        {verifiedSession ? (
          <SampleLoanRequests apiBase={API_BASE} token={verifiedSession} key={verifiedSession} />
        ) : (
          <p className="note">Hãy nộp và xác minh hồ sơ mẫu để đăng yêu cầu vay hoặc cấp vốn. Sau khi duyệt, chọn <strong>Tải lại hồ sơ</strong> ở phần <a href="#ho-so">Hồ sơ</a>.</p>
        )}
      </section>

      <details className="card">
        <summary>Trạng thái kỹ thuật</summary>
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
      </details>
    </main>
  );
}
