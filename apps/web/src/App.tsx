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

const walletPage = { id: 'vi', label: 'Ví Testnet' };
const loanPage = { id: 'yeu-cau-vay', label: 'Khoản vay và trả nợ' };
const restructuringPage = { id: 'co-cau-no', label: 'Cơ cấu nợ' };
const defaultReviewPage = { id: 'no-xau', label: 'Xem xét nợ xấu' };
const workspacePages = {
  BORROWER: [walletPage, { id: 'ho-so', label: 'Hồ sơ và chứng từ' },
    { id: 'ket-qua', label: 'Kết quả tín nhiệm' }, loanPage, restructuringPage,
    { id: 'tinh-thu', label: 'Tình huống tính thử' }],
  LENDER: [{ ...loanPage, label: 'Cấp vốn mẫu' }, restructuringPage, walletPage],
  REVIEWER: [{ id: 'ho-so', label: 'Hàng chờ duyệt hồ sơ' }, defaultReviewPage],
  RISK_MANAGER: [defaultReviewPage, { id: 'quy-du-phong', label: 'Quỹ dự phòng' }, restructuringPage],
};
const supportPage = { id: 'ky-thuat', label: 'Trạng thái kỹ thuật' };

export function App() {
  const [requestedPage, setRequestedPage] = useState(() => location.hash.slice(1));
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

  useEffect(() => {
    const onHashChange = () => {
      setRequestedPage(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  async function signOut() {
    setSigningOut(true);
    setSessionError('');
    try {
      await fetchJson(API_BASE + '/v1/auth/logout', {});
      setAccount(null);
      setBorrowerCase(null);
      setRequestedPage('');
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

  const pages = account ? [...workspacePages[account.role], supportPage] : [];
  const defaultPage = account?.role === 'BORROWER' && account.walletAddress ? 'ho-so' : pages[0]?.id;
  const activePage = pages.some(({ id }) => id === requestedPage) ? requestedPage : defaultPage;

  return (
    <main className="container" id="main-content">
      {!account && <header className="header">
        <span className="badge">Stellar Testnet · Bản thử</span>
        <h1>Vay vốn dựa trên dòng tiền đã xác minh</h1>
        <p>Người vay chứng minh thu nhập hoặc doanh thu để nhận hạn mức tham chiếu. Người cho vay xem kết quả và tự chọn khoản muốn cấp vốn.</p>
        <p className="demo-disclosure">Dùng chứng từ và tiền mẫu. Ví Testnet dùng để xác minh địa chỉ ở bước đầu.</p>
      </header>}

      {sessionError && <p role="alert" className="pill pill-err">{sessionError}</p>}
      {checkingSession && <p role="status">Đang kiểm tra phiên đăng nhập…</p>}
      {!checkingSession && !account && (
        <AccountPanel apiBase={API_BASE} onSignedIn={(signedIn) => {
          setSessionError('');
          setAccount(signedIn);
        }} />
      )}
      {account && (
        <header className="card account-bar workspace-header">
          <div>
            <h1>Stellar · Vay ngang hàng</h1>
            <span className="pill pill-neutral">{roleLabels[account.role]}</span>
          </div>
          <div>
            <strong>{account.username}</strong>
            <button className="secondary" type="button" disabled={signingOut} onClick={() => void signOut()}>Đăng xuất</button>
          </div>
        </header>
      )}
      <div className={account ? 'workspace-layout' : undefined}>
        {account && (
          <nav className="workspace-nav" aria-label="Khu vực làm việc">
            {pages.map(({ id, label }) => (
              <a key={id} href={'#' + id} aria-current={activePage === id ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
        )}
        <div className="workspace-content">
          {(account?.role === 'BORROWER' || account?.role === 'LENDER') && (
            <div hidden={activePage !== 'vi'}>
              <WalletPanel key={account.id} apiBase={API_BASE} address={account.walletAddress}
                onLinked={(walletAddress) => {
                  setAccount((current) => current?.id === account.id ? { ...current, walletAddress } : current);
                  if (account.role === 'BORROWER') location.hash = 'ho-so';
                }} />
            </div>
          )}
          {account?.role === 'BORROWER' && (
            <>
              <div hidden={activePage !== 'ho-so'}>
                {account.walletAddress ? (
                  <SampleOnboarding key={account.id} apiBase={API_BASE} role="BORROWER" onCase={setBorrowerCase} />
                ) : (
                  <section className="card sample-intake" id="ho-so">
                    <h2>Hồ sơ và chứng từ</h2>
                    <p>Liên kết <a href="#vi">ví Testnet</a> để bắt đầu tạo hồ sơ.</p>
                  </section>
                )}
              </div>
              <div hidden={activePage !== 'ket-qua'}>
                <SampleAssessmentCard record={borrowerCase} />
                <a href="#ho-so" className="action-link">Về hồ sơ để tải lại trạng thái</a>
              </div>
            </>
          )}
          {(account?.role === 'REVIEWER' || account?.role === 'RISK_MANAGER') && (
            <div id="no-xau" hidden={activePage !== 'no-xau'}>
              <SampleDefaultReviews key={account.id} apiBase={API_BASE} role={account.role} />
            </div>
          )}
          {account?.role === 'REVIEWER' && (
            <div hidden={activePage !== 'ho-so'}>
              <SampleOnboarding key={account.id} apiBase={API_BASE} role="REVIEWER" onCase={setBorrowerCase} />
            </div>
          )}
          {account?.role === 'RISK_MANAGER' && (
            <div id="quy-du-phong" hidden={activePage !== 'quy-du-phong'}>
              <SampleReserveFund key={account.id} apiBase={API_BASE} />
            </div>
          )}
          {account && account.role !== 'REVIEWER' && (
            <div hidden={activePage !== 'co-cau-no'}>
              <SampleRestructuring key={account.id} apiBase={API_BASE} role={account.role} />
            </div>
          )}
          {(account?.role === 'BORROWER' || account?.role === 'LENDER') && (
            <section className="card sample-intake" hidden={activePage !== 'yeu-cau-vay'} id="yeu-cau-vay" tabIndex={-1} aria-labelledby="loan-workspace-title">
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
            <section className="card reference-tools" id="tinh-thu" hidden={activePage !== 'tinh-thu'}>
              <h2>Tình huống tính thử</h2>
              <TestCreditScore />
              <TestLoanQuote />
            </section>
          )}

          {account && <section className="card" id="ky-thuat" hidden={activePage !== 'ky-thuat'}>
            <h2>Trạng thái kỹ thuật</h2>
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
          </section>}
        </div>
      </div>
    </main>
  );
}
