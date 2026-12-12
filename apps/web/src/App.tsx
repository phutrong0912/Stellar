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
import { SampleTools } from './SampleTools.js';
import { WorkspaceOverview } from './WorkspaceOverview.js';
import { WorkspaceCover } from './WorkspaceCover.js';
import {
  ArrowRightIcon,
  BrandMarkIcon,
  ClockIcon,
  LockIcon,
  LogOutIcon,
  MoonIcon,
  NavPageIcon,
  ShieldCheckIcon,
  SunIcon,
} from './Icons.js';
import { fetchJson, message, RequestError } from './sampleApi.js';

const configuredBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const loopback = /^(?:localhost|127\.0\.0\.1)$/;
const API_BASE = loopback.test(location.hostname)
  ? configuredBase.replace(/^http:\/\/(?:localhost|127\.0\.0\.1)(?=:)/, 'http://' + location.hostname)
  : configuredBase;

const overviewPage = { id: 'tong-quan', label: 'Tổng quan' };
const walletPage = { id: 'vi', label: 'Ví Testnet' };
const loanPage = { id: 'yeu-cau-vay', label: 'Khoản vay và trả nợ' };
const restructuringPage = { id: 'co-cau-no', label: 'Cơ cấu nợ' };
const defaultReviewPage = { id: 'no-xau', label: 'Xem xét nợ xấu' };
const workspacePages = {
  BORROWER: [walletPage, { id: 'ho-so', label: 'Hồ sơ và chứng từ' },
    { id: 'ket-qua', label: 'Kết quả tín nhiệm' }, loanPage, restructuringPage,
    { id: 'tinh-thu', label: 'Tình huống tính thử' }],
  LENDER: [{ ...loanPage, label: 'Cấp vốn' }, restructuringPage, walletPage],
  REVIEWER: [{ id: 'ho-so', label: 'Hàng chờ duyệt hồ sơ' }, defaultReviewPage],
  RISK_MANAGER: [defaultReviewPage, { id: 'quy-du-phong', label: 'Quỹ dự phòng' }, restructuringPage],
};
const supportPage = { id: 'ky-thuat', label: 'Trạng thái kỹ thuật' };

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('stellar_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [requestedPage, setRequestedPage] = useState(() => location.hash.slice(1));
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [config, setConfig] = useState<StellarConfigResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [borrowerCase, setBorrowerCase] = useState<SampleCase | null>(null);
  const [borrowerCaseLoaded, setBorrowerCaseLoaded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyContractId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((current) => current === id ? null : current), 2000);
    } catch {
      setCopiedId(null);
    }
  }
  const receiveBorrowerCase = useCallback((record: SampleCase | null) => {
    setBorrowerCase(record);
    setBorrowerCaseLoaded(true);
  }, []);
  const updateBorrowerAssessment = useCallback((assessment: SampleAssessment | null) => {
    setBorrowerCase((record) => record ? { ...record, assessment } : record);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('stellar_theme', theme);
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }, [theme]);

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
      setBorrowerCaseLoaded(false);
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

  const isTestnet = config?.settlementMode === 'TESTNET';
  const roleNavPages = account
    ? [overviewPage, ...workspacePages[account.role].map((page) =>
        account.role === 'LENDER' && page.id === 'yeu-cau-vay' && isTestnet
          ? { ...page, label: 'Cấp vốn Testnet' }
          : page
      )]
    : [];
  const pages = account ? [...roleNavPages, supportPage] : [];
  const defaultPage = pages[0]?.id;
  const activePage = pages.some(({ id }) => id === requestedPage) ? requestedPage : defaultPage;

  const loanTitle = account?.role === 'LENDER'
    ? (isTestnet ? 'Cấp vốn Testnet' : 'Cấp vốn mẫu')
    : 'Khoản vay và trả nợ';
  const canViewLoans = Boolean(account?.role === 'LENDER' || (account?.walletAddress && borrowerCase?.status === 'VERIFIED'));
  const loadingBorrowerCase = Boolean(account?.role === 'BORROWER' && account.walletAddress && !borrowerCaseLoaded);
  const waitingForReview = borrowerCase?.status === 'SUBMITTED';
  const needsSupplement = borrowerCase?.status === 'NEEDS_INFO';

  const displayName = (() => {
    if (!account) return '';
    try {
      const saved = localStorage.getItem(`stellar_profile_${account.username}`);
      const parsed = saved ? (JSON.parse(saved) as { fullName?: string }) : null;
      return parsed?.fullName?.trim() || account.username;
    } catch {
      return account.username;
    }
  })();

  if (!account) {
    return (
      <main className="container entry-layout" id="main-content">
        <header className="header entry-hero">
          <div className="entry-hero-top">
            <div className="brand">
              <span className="brand-mark"><BrandMarkIcon /></span>
              <span>Stellar</span>
            </div>
            <button
              type="button"
              className="theme-toggle theme-toggle-hero"
              onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
            </button>
          </div>
          <div className="entry-hero-copy">
            <h1>Vay ngang hàng<br className="entry-break" /> dựa trên dòng tiền</h1>
            <p>Người vay xác minh dòng tiền để nhận điểm tín nhiệm và hạn mức. Người cho vay chọn khoản muốn cấp vốn minh bạch qua Soroban Escrow.</p>
            <ul className="trust-strip" aria-label="Nguyên tắc bảo mật và minh bạch">
              <li><LockIcon /> Ví không lưu ký (Non-custodial)</li>
              <li><ShieldCheckIcon width={15} height={15} /> Chứng từ mã hóa off-chain · SBT on-chain</li>
            </ul>
            <p className="demo-disclosure">Bản thử trên Stellar Testnet · Chứng từ và tài sản thử nghiệm</p>
          </div>
        </header>
        <div className="entry-panel">
          {sessionError && <p role="alert" className="pill pill-err">{sessionError}</p>}
          {checkingSession ? <p role="status">Đang kiểm tra phiên đăng nhập…</p> : (
            <AccountPanel apiBase={API_BASE} onSignedIn={(signedIn) => {
              setSessionError('');
              setAccount(signedIn);
            }} />
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="container" id="main-content">
      {sessionError && <p role="alert" className="pill pill-err">{sessionError}</p>}
      {account && (
        <header className="card account-bar workspace-header">
          <div>
            <h1 className="brand">
              <span className="brand-mark"><BrandMarkIcon /></span>
              <span>Stellar</span>
              <span className="brand-subtitle">Vay ngang hàng</span>
            </h1>
            {config && (
              <span className={`workspace-network ${config.settlementMode === 'TESTNET' ? 'is-testnet' : ''}`}>
                <span className="network-dot" aria-hidden="true" />
                {config.settlementMode === 'TESTNET' ? 'Vốn Testnet' : 'Vốn mô phỏng'}
              </span>
            )}
          </div>
          <div>
            <div className="workspace-account">
              <strong>{displayName}</strong>
              <span>{displayName !== account.username ? `@${account.username} · ` : ''}{roleLabels[account.role]}</span>
            </div>
            <button
              className="secondary theme-toggle"
              type="button"
              onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
            </button>
            <button className="secondary logout-button" type="button" disabled={signingOut} onClick={() => void signOut()}>
              <LogOutIcon />
              <span>Đăng xuất</span>
            </button>
          </div>
        </header>
      )}
      <div className="workspace-layout">
        {account && (
          <nav className="workspace-nav" aria-label="Khu vực làm việc">
            {roleNavPages.map(({ id, label }) => (
              <a key={id} href={'#' + id} aria-current={activePage === id ? 'page' : undefined}>
                <NavPageIcon id={id} />
                <span>{label}</span>
              </a>
            ))}
          </nav>
        )}
        <div className="workspace-content">
          {account && activePage === overviewPage.id && (
            <WorkspaceOverview key={account.id} apiBase={API_BASE} account={account}
              borrowerCase={borrowerCase} borrowerCaseLoaded={borrowerCaseLoaded} />
          )}
          {(account?.role === 'BORROWER' || account?.role === 'LENDER') && (
            <div hidden={activePage !== 'vi'}>
              <WalletPanel key={account.id} apiBase={API_BASE} address={account.walletAddress} config={config} active={activePage === walletPage.id}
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
                  <SampleOnboarding key={account.id} apiBase={API_BASE} role="BORROWER" onCase={receiveBorrowerCase} />
                ) : (
                  <section className="card sample-intake" id="ho-so">
                    <WorkspaceCover id="sample-title" title="Hồ sơ và chứng từ" image="documents" />
                    <p>Liên kết <a href="#vi">ví Testnet</a> để bắt đầu tạo hồ sơ.</p>
                  </section>
                )}
              </div>
              <div hidden={activePage !== 'ket-qua'}>
                <SampleAssessmentCard record={borrowerCase} apiBase={API_BASE} />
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
              <WorkspaceCover id="loan-workspace-title" title={loanTitle} image="finance">
                {account.role === 'LENDER' ? 'Xem yêu cầu và chọn khoản muốn cấp vốn.'
                  : 'Theo dõi yêu cầu, hạn mức và các kỳ trả nợ của bạn.'}
              </WorkspaceCover>
              {loadingBorrowerCase ? <p role="status">Đang tải hồ sơ…</p> : canViewLoans ? (
                <SampleLoanRequests key={account.id} apiBase={API_BASE} role={account.role} applicantId={borrowerCase?.applicantId}
                  onAssessment={account.role === 'BORROWER' ? updateBorrowerAssessment : undefined} />
              ) : (
                <div className="loan-empty">
                  <span className="loan-empty-symbol" aria-hidden="true">
                    {waitingForReview ? <ClockIcon /> : <ArrowRightIcon width={20} height={20} />}
                  </span>
                  <div>
                    <h3>{waitingForReview ? 'Hồ sơ đang chờ duyệt' : needsSupplement ? 'Hồ sơ cần bổ sung' : 'Hoàn tất hồ sơ để đăng vay'}</h3>
                    <p>{waitingForReview ? 'Sau khi hồ sơ được xác minh, quay lại tab này để mở chức năng đăng vay.'
                      : needsSupplement ? 'Mở hồ sơ để xem yêu cầu và gửi chứng từ bổ sung.'
                        : 'Tạo hồ sơ, thêm chứng từ rồi gửi để người duyệt xác minh.'}</p>
                    <a className="action-link" href="#ho-so">Mở hồ sơ <ArrowRightIcon /></a>
                  </div>
                </div>
              )}
            </section>
          )}

          {account?.role === 'BORROWER' && (
            <section id="tinh-thu" aria-labelledby="sample-tools-title" hidden={activePage !== 'tinh-thu'}>
              <SampleTools />
            </section>
          )}

          {account && <section className="card" id="ky-thuat" hidden={activePage !== 'ky-thuat'}>
            <header className="utility-header">
              <h2>Trạng thái kỹ thuật</h2>
              <p>Tình trạng kết nối của bản demo.</p>
            </header>
            {apiError ? (
              <p className="pill pill-err">API chưa sẵn sàng: {apiError}</p>
            ) : !ready ? (
              <p>Đang kiểm tra kết nối...</p>
            ) : (
              <div className="service-status-grid">
                <div className="service-status">
                  <span>Cơ sở dữ liệu</span>
                  <span className={`pill ${ready.checks.database.ok ? 'pill-ok' : 'pill-err'}`}>
                    {ready.checks.database.ok ? 'Kết nối tốt' : 'Lỗi DB'}
                  </span>
                </div>
                <div className="service-status">
                  <span>Stellar Testnet</span>
                  <span className={`pill ${ready.checks.stellarRpc.ok ? 'pill-ok' : 'pill-warn'}`}>
                    {ready.checks.stellarRpc.ok
                      ? `Ledger #${ready.checks.stellarRpc.latestLedger ?? '-'}`
                      : ready.checks.stellarRpc.error ?? 'Chưa kết nối'}
                  </span>
                </div>
                <div className="service-status">
                  <span>Mạng giao dịch</span>
                  <span className="mono">{config?.network ?? 'TESTNET'}</span>
                </div>
                <div className="service-status">
                  <span>Tài sản thử nghiệm</span>
                  <span className="mono">
                    {config?.assetCode ?? 'USDC'} ({config?.decimals ?? 7} số lẻ)
                  </span>
                </div>
                {config?.reputationContractId && (
                  <div className="service-status service-status-wide">
                    <span>Hợp đồng SBT Reputation</span>
                    <div className="contract-row">
                      <a
                        className="mono contract-link"
                        href={`https://stellar.expert/explorer/testnet/contract/${config.reputationContractId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {config.reputationContractId}
                      </a>
                      <button type="button" className="secondary copy-chip" onClick={() => void copyContractId(config.reputationContractId!)}>
                        {copiedId === config.reputationContractId ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                )}
                {config?.escrowContractId && (
                  <div className="service-status service-status-wide">
                    <span>Hợp đồng Soroban Escrow</span>
                    <div className="contract-row">
                      <a
                        className="mono contract-link"
                        href={`https://stellar.expert/explorer/testnet/contract/${config.escrowContractId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {config.escrowContractId}
                      </a>
                      <button type="button" className="secondary copy-chip" onClick={() => void copyContractId(config.escrowContractId!)}>
                        {copiedId === config.escrowContractId ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                )}
                {config?.assetSacId && (
                  <div className="service-status service-status-wide">
                    <span>Hợp đồng tài sản SAC ({config.assetCode})</span>
                    <div className="contract-row">
                      <a
                        className="mono contract-link"
                        href={`https://stellar.expert/explorer/testnet/contract/${config.assetSacId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {config.assetSacId}
                      </a>
                      <button type="button" className="secondary copy-chip" onClick={() => void copyContractId(config.assetSacId!)}>
                        {copiedId === config.assetSacId ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>}
          <footer className="workspace-footer">
            <span>Dữ liệu và tài sản thử nghiệm</span>
            {activePage !== supportPage.id && <a href={'#' + supportPage.id}>Trạng thái kỹ thuật</a>}
          </footer>
        </div>
      </div>
    </main>
  );
}
