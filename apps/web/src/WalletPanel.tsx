import { useCallback, useEffect, useState } from 'react';
import { getNetworkDetails, isConnected, requestAccess, signMessage } from '@stellar/freighter-api';
import { STELLAR_TESTNET_PASSPHRASE, type StellarConfigResponse } from '@stellar-p2p/shared';
import { fetchJson } from './sampleApi.js';

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  balance: string;
}

interface WalletBalances {
  xlm: string;
  asset: string | null;
}

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function formatBalance(raw: string): string {
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? numberFormat.format(value) : raw;
}

export function WalletPanel({ apiBase, address, config, active = true, onLinked }: {
  apiBase: string;
  address: string | null;
  config?: StellarConfigResponse | null;
  active?: boolean;
  onLinked: (address: string) => void;
}) {
  const horizonUrl = config?.horizonUrl;
  const assetCode = config?.assetCode ?? 'TVND';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showInstall, setShowInstall] = useState(false);
  const [copied, setCopied] = useState(false);
  const [balances, setBalances] = useState<WalletBalances | null>(null);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [balanceError, setBalanceError] = useState('');
  const [anchorMode, setAnchorMode] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [anchorAmount, setAnchorAmount] = useState('3000000');
  const [anchorPreviewed, setAnchorPreviewed] = useState(false);

  const loadBalances = useCallback(async (signal?: AbortSignal) => {
    if (!address) return;
    const base = (horizonUrl || 'https://horizon-testnet.stellar.org').replace(/\/$/, '');
    setLoadingBalances(true);
    setBalanceError('');
    try {
      const response = await fetch(`${base}/accounts/${address}`, { signal });
      if (!response.ok) {
        throw new Error(response.status === 404 ? 'Ví chưa được nạp XLM trên Testnet.' : 'Chưa tải được số dư từ Horizon Testnet.');
      }
      const data = (await response.json()) as { balances?: HorizonBalance[] };
      const list = data.balances ?? [];
      const native = list.find((item) => item.asset_type === 'native');
      const token = list.find((item) => item.asset_code === assetCode);
      setBalances({
        xlm: native ? formatBalance(native.balance) : '0',
        asset: token ? formatBalance(token.balance) : null,
      });
    } catch (err) {
      if (!signal?.aborted) {
        setBalanceError(err instanceof Error ? err.message : 'Chưa tải được số dư từ Horizon Testnet.');
      }
    } finally {
      if (!signal?.aborted) setLoadingBalances(false);
    }
  }, [address, horizonUrl, assetCode]);

  useEffect(() => {
    if (!address) {
      setBalances(null);
      setBalanceError('');
      return;
    }
    if (!active) return;
    const controller = new AbortController();
    void loadBalances(controller.signal);
    return () => controller.abort();
  }, [address, active, loadBalances]);

  async function copyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function connect() {
    setBusy(true);
    setError('');
    setShowInstall(false);
    try {
      const detected = await isConnected();
      if (!detected.isConnected) {
        setShowInstall(true);
        throw new Error('Trình duyệt này chưa có tiện ích Freighter (Varial).');
      }
      const access = await requestAccess();
      if (access.error || !access.address) throw new Error('Hãy mở khóa ví và cho phép ứng dụng xem địa chỉ ví.');
      const network = await getNetworkDetails();
      if (network.error || network.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) {
        throw new Error('Chuyển ví sang Stellar Testnet rồi thử lại.');
      }
      const challenge = await fetchJson<{ nonce: string; message: string }>(apiBase + '/v1/wallet/challenge', { address: access.address });
      const signed = await signMessage(challenge.message, {
        address: access.address, networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
      });
      if (signed.error || !signed.signedMessage || signed.signerAddress !== access.address) {
        throw new Error('Hãy xác nhận ký thông điệp bằng đúng ví vừa chọn.');
      }
      const signature = typeof signed.signedMessage === 'string' ? signed.signedMessage : signed.signedMessage.toString('base64');
      const result = await fetchJson<{ walletAddress: string }>(apiBase + '/v1/wallet/verify', { nonce: challenge.nonce, signature });
      onLinked(result.walletAddress);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kết nối ví chưa thành công.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="vi" className="card sample-intake wallet-panel" aria-labelledby="wallet-title" tabIndex={-1}>
      <div className="section-heading">
        <h2 id="wallet-title">Ví Stellar của bạn</h2>
        <span className={'pill ' + (address ? 'pill-ok' : 'pill-neutral')}>{address ? 'Đã xác minh ví' : 'Testnet'}</span>
      </div>
      {address ? (
        <div className="wallet-linked-box">
          <div className="wallet-balance-grid">
            <div className="service-status">
              <span>Số dư {assetCode} (Testnet)</span>
              <strong className="wallet-balance-value">
                {loadingBalances && !balances ? 'Đang tải…'
                  : balances?.asset !== null && balances?.asset !== undefined ? `${balances.asset} ${assetCode}`
                    : `Chưa bật trustline ${assetCode}`}
              </strong>
            </div>
            <div className="service-status">
              <span>Số dư XLM (phí mạng)</span>
              <strong className="wallet-balance-value">
                {loadingBalances && !balances ? 'Đang tải…' : `${balances?.xlm ?? '—'} XLM`}
              </strong>
            </div>
          </div>
          {balanceError && <p className="pill pill-warn" role="status">{balanceError}</p>}
          <p className="wallet-address mono">{address}</p>
          <div className="wallet-actions">
            <button type="button" className="secondary" onClick={() => void copyAddress()}>
              {copied ? 'Đã sao chép địa chỉ' : 'Sao chép địa chỉ'}
            </button>
            <button type="button" className="secondary" disabled={loadingBalances} onClick={() => void loadBalances()}>
              {loadingBalances ? 'Đang cập nhật…' : 'Tải lại số dư'}
            </button>
            <a
              className="document-action"
              href={`https://stellar.expert/explorer/testnet/account/${address}`}
              target="_blank"
              rel="noreferrer"
            >
              Xem trên Stellar Expert
            </a>
          </div>
          <details className="anchor-sandbox">
            <summary>Mô phỏng cổng Anchor (SEP-24 Sandbox · Lộ trình sau MVP)</summary>
            <p className="anchor-disclosure">
              Minh họa luồng nạp/rút VNĐ ↔ {assetCode} qua Anchor theo chuẩn SEP-10/SEP-24. Chỉ mô phỏng giao diện, không phát sinh giao dịch VNĐ thật.
            </p>
            <div className="tool-switch" role="group" aria-label="Chọn chiều giao dịch Anchor">
              <button type="button" aria-pressed={anchorMode === 'DEPOSIT'} onClick={() => { setAnchorMode('DEPOSIT'); setAnchorPreviewed(false); }}>
                Nạp VNĐ → {assetCode}
              </button>
              <button type="button" aria-pressed={anchorMode === 'WITHDRAW'} onClick={() => { setAnchorMode('WITHDRAW'); setAnchorPreviewed(false); }}>
                Rút {assetCode} → VNĐ
              </button>
            </div>
            <div className="form-grid">
              <label>
                Số tiền mô phỏng ({anchorMode === 'DEPOSIT' ? 'VNĐ' : assetCode})
                <input
                  inputMode="numeric"
                  value={anchorAmount}
                  onChange={(event) => {
                    setAnchorAmount(event.target.value.replace(/[^\d]/g, ''));
                    setAnchorPreviewed(false);
                  }}
                />
              </label>
              <div className="service-status">
                <span>Nhận dự kiến (tỷ giá 1:1 · phí 0)</span>
                <strong className="mono">
                  {numberFormat.format(Number(anchorAmount || '0'))} {anchorMode === 'DEPOSIT' ? assetCode : 'VNĐ'}
                </strong>
              </div>
            </div>
            <button
              type="button"
              className="secondary"
              disabled={!anchorAmount || Number(anchorAmount) <= 0}
              onClick={() => setAnchorPreviewed(true)}
            >
              Xem quy trình SEP-10 / SEP-24 mẫu
            </button>
            {anchorPreviewed && (
              <ol className="anchor-steps" role="status">
                <li><strong>SEP-10:</strong> Ví <span className="mono">{address.slice(0, 6)}…{address.slice(-6)}</span> ký xác thực phiên với Anchor.</li>
                <li><strong>SEP-24:</strong> {anchorMode === 'DEPOSIT'
                  ? `Tạo mã chuyển khoản VietQR ${numberFormat.format(Number(anchorAmount))} VNĐ.`
                  : `Khởi tạo lệnh rút ${numberFormat.format(Number(anchorAmount))} ${assetCode} về tài khoản ngân hàng.`}</li>
                <li><strong>Stellar Ledger:</strong> {anchorMode === 'DEPOSIT'
                  ? `Anchor phát hành ${numberFormat.format(Number(anchorAmount))} ${assetCode} qua trustline của ví.`
                  : `Chuyển ${numberFormat.format(Number(anchorAmount))} ${assetCode} tới tài khoản Anchor và giải ngân VNĐ.`}</li>
              </ol>
            )}
          </details>
        </div>
      ) : (
        <>
          <p>Mở Freighter (Varial), chọn mạng Testnet và ký một thông điệp để xác minh địa chỉ. Bước này chỉ xác minh ví.</p>
          {error && <p className="pill pill-err" role="alert">{error}</p>}
          <div className="wallet-actions">
            <button type="button" disabled={busy} onClick={() => void connect()}>{busy ? 'Đang chờ ví xác nhận…' : 'Kết nối ví Testnet'}</button>
            {showInstall && <a href="https://freighter.app/" target="_blank" rel="noreferrer">Cài tiện ích ví</a>}
          </div>
        </>
      )}
    </section>
  );
}
