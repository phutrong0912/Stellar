import { useCallback, useEffect, useState } from 'react';
import {
  type Account,
  type SampleCase,
  type SampleAssessment,
  type ReadyResponse,
  type StellarConfigResponse,
} from '@stellar-p2p/shared';

import { AccountPanel, roleLabels } from './AccountPanel.js';
import { SampleOnboarding } from './SampleOnboarding.js';
import { SampleLoanRequests } from './SampleLoanRequests.js';
import { SampleDefaultReviews } from './SampleDefaultReviews.js';
import { SampleReserveFund } from './SampleReserveFund.js';
import { SampleRestructuring } from './SampleRestructuring.js';
import { SampleAssessmentCard } from './SampleAssessmentCard.js';
import { WalletPanel } from './WalletPanel.js';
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
  const [borrowerCase, setBorrowerCase] = useState<SampleCase | null>(null);
  const updateBorrowerAssessment = useCallback((assessment: SampleAssessment | null) => {
    setBorrowerCase((record) => record ? { ...record, assessment } : record);
  }, []);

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
      setBorrowerCase(null);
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
        <span className="badge">Stellar Testnet · Bản thử</span>
        <h1>Vay vốn dựa trên dòng tiền đã xác minh</h1>
        <p>Người vay chứng minh thu nhập hoặc doanh thu để nhận hạn mức tham chiếu. Người cho vay xem kết quả và tự chọn khoản muốn cấp vốn.</p>
        <p className="demo-disclosure">Dùng chứng từ và tiền mẫu. Ví Testnet dùng để xác minh địa chỉ ở bước đầu.</p>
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
              <li><a href="#vi" aria-current={!account.walletAddress ? 'step' : undefined}>Kết nối ví</a></li>
              <li><a href="#ho-so" aria-current={account.walletAddress && (!borrowerCase || borrowerCase.status === 'DRAFT' || borrowerCase.status === 'NEEDS_INFO') ? 'step' : undefined}>Nộp hồ sơ</a></li>
              <li><a href="#ket-qua" aria-current={account.walletAddress && borrowerCase?.status === 'SUBMITTED' ? 'step' : undefined}>Xem kết quả</a></li>
              <li><a href="#yeu-cau-vay" aria-current={account.walletAddress && borrowerCase?.status === 'VERIFIED' ? 'step' : undefined}>Khoản vay và trả nợ</a></li>
            </ol>
          </nav>
          <WalletPanel key={account.id} apiBase={API_BASE} address={account.walletAddress}
            onLinked={(walletAddress) => setAccount((current) => current?.id === account.id ? { ...current, walletAddress } : current)} />
          {account.walletAddress ? (
            <SampleOnboarding key={account.id} apiBase={API_BASE} role="BORROWER" onCase={setBorrowerCase} />
          ) : (
            <section className="card sample-intake" id="ho-so">
              <h2>Hồ sơ và chứng từ</h2>
              <p>Liên kết <a href="#vi">ví Testnet</a> để bắt đầu tạo hồ sơ.</p>
            </section>
          )}
          <SampleAssessmentCard record={borrowerCase} />
        </>
      )}
      {account?.role === 'LENDER' && (
        <WalletPanel key={account.id} apiBase={API_BASE} address={account.walletAddress}
          onLinked={(walletAddress) => setAccount((current) => current?.id === account.id ? { ...current, walletAddress } : current)} />
      )}
      {(account?.role === 'REVIEWER' || account?.role === 'RISK_MANAGER') && (
        <SampleDefaultReviews key={account.id} apiBase={API_BASE} role={account.role} />
      )}
      {account?.role === 'REVIEWER' && (
        <SampleOnboarding key={account.id} apiBase={API_BASE} role="REVIEWER" onCase={setBorrowerCase} />
      )}
      {account?.role === 'RISK_MANAGER' && <SampleReserveFund key={account.id} apiBase={API_BASE} />}
      {account && account.role !== 'REVIEWER' && (
        <SampleRestructuring key={account.id} apiBase={API_BASE} role={account.role} />
      )}
      {(account?.role === 'BORROWER' || account?.role === 'LENDER') && (
        <section className="card sample-intake" id="yeu-cau-vay" tabIndex={-1} aria-labelledby="loan-workspace-title">
          <h2 id="loan-workspace-title">{account.role === 'LENDER' ? 'Cấp vốn mẫu' : 'Khoản vay và trả nợ'}</h2>
          {account.role === 'LENDER' || (account.walletAddress && borrowerCase?.status === 'VERIFIED') ? (
            <SampleLoanRequests key={account.id} apiBase={API_BASE} role={account.role} applicantId={borrowerCase?.applicantId}
              onAssessment={account.role === 'BORROWER' ? updateBorrowerAssessment : undefined} />
          ) : (
            <p className="note">Hãy gửi hồ sơ mẫu để người duyệt xác minh. Sau khi duyệt, chọn <strong>Tải lại hồ sơ</strong> ở phần <a href="#ho-so">Hồ sơ</a> để mở chức năng đăng vay.</p>
          )}
        </section>
      )}

      {account?.role === 'BORROWER' && (
        <details className="card reference-tools">
          <summary>Xem thêm các tình huống tính thử</summary>
          <TestCreditScore />
          <TestLoanQuote />
        </details>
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
