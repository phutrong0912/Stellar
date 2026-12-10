import { useEffect, useState } from 'react';
import {
  type Account,
  type ReadyResponse,
  type StellarConfigResponse,
} from '@stellar-p2p/shared';

import { AccountPanel, roleLabels } from './AccountPanel.js';
import { SampleOnboarding } from './SampleOnboarding.js';
import { SampleLoanRequests } from './SampleLoanRequests.js';
import { TestCreditScore } from './TestCreditScore.js';
import { TestLoanQuote } from './TestLoanQuote.js';
import { fetchJson, message, RequestError } from './sampleApi.js';

const configuredBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const loopback = /^(?:localhost|127\.0\.0\.1)$/;
const API_BASE = loopback.test(location.hostname)
  ? configuredBase.replace(/^http:\/\/(?:localhost|127\.0\.0\.1)(?=:)/, 'http://' + location.hostname)
  : configuredBase;

export function App() {
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [config, setConfig] = useState<StellarConfigResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchJson<Account>(API_BASE + '/v1/auth/me', undefined, controller.signal)
      .then(setAccount)
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !(error instanceof RequestError && error.status === 401)) {
          setSessionError(message(error));
        }
      })
      .finally(() => { if (!controller.signal.aborted) setCheckingSession(false); });
    return () => controller.abort();
  }, []);

  async function signOut() {
    setSigningOut(true);
    setSessionError('');
    try {
      await fetchJson(API_BASE + '/v1/auth/logout', {});
      setAccount(null);
      setVerified(false);
      history.replaceState(null, '', location.pathname + location.search);
      window.scrollTo(0, 0);
    } catch (error) {
      setSessionError(message(error));
    } finally {
      setSigningOut(false);
    }
  }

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

      {sessionError && <p role="alert" className="pill pill-err">{sessionError}</p>}
      {checkingSession && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
      {!checkingSession && !account && (
        <AccountPanel apiBase={API_BASE} onSignedIn={(signedIn) => {
          setSessionError('');
          setAccount(signedIn);
        }} />
      )}
      {account && (
        <div className="card sample-intake account-bar">
          <div>
            <strong>{account.username}</strong>
            <span className="pill pill-neutral">{roleLabels[account.role]}</span>
          </div>
          <button className="secondary" type="button" disabled={signingOut} onClick={() => void signOut()}>Đăng xuất</button>
        </div>
      )}
      {account?.role === 'BORROWER' && (
        <>
          <nav className="workflow-nav" aria-label="Các bước trải nghiệm">
            <ol>
              <li><a href="#ho-so">Hồ sơ</a></li>
              <li><a href="#cham-diem">Điểm tín nhiệm</a></li>
              <li><a href="#han-muc">Hạn mức và lịch trả</a></li>
              <li><a href="#yeu-cau-vay">Yêu cầu vay</a></li>
            </ol>
          </nav>
          <SampleOnboarding key={account.id} apiBase={API_BASE} role="BORROWER" onVerified={setVerified} />
          <TestCreditScore />
          <TestLoanQuote />
        </>
      )}
      {account?.role === 'REVIEWER' && (
        <SampleOnboarding key={account.id} apiBase={API_BASE} role="REVIEWER" onVerified={setVerified} />
      )}
      {account && account.role !== 'REVIEWER' && (
        <section className="card sample-intake" id="yeu-cau-vay" tabIndex={-1} aria-labelledby="loan-workspace-title">
          <h2 id="loan-workspace-title">{account.role === 'LENDER' ? 'Cấp vốn mẫu' : 'Yêu cầu vay'}</h2>
          {account.role === 'LENDER' || verified ? (
            <SampleLoanRequests key={account.id} apiBase={API_BASE} role={account.role} />
          ) : (
            <p className="note">Hãy gửi hồ sơ mẫu để người duyệt xác minh. Sau khi duyệt, chọn <strong>Tải lại hồ sơ</strong> ở phần <a href="#ho-so">Hồ sơ</a> để mở chức năng đăng vay.</p>
          )}
        </section>
      )}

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
