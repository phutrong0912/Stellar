import { useEffect, useState } from 'react';
import { getNetworkDetails, isConnected, requestAccess, signMessage } from '@stellar/freighter-api';
import { STELLAR_TESTNET_PASSPHRASE, type StellarConfigResponse } from '@stellar-p2p/shared';
import { fetchJson } from './sampleApi.js';

type HorizonBalance = {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
  is_authorized?: boolean;
};

export function WalletPanel({ apiBase, address, config, active, onLinked }: {
  apiBase: string;
  address: string | null;
  config: StellarConfigResponse | null;
  active: boolean;
  onLinked: (address: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showInstall, setShowInstall] = useState(false);

  const [refresh, setRefresh] = useState(0);
  const [ledger, setLedger] = useState<{ address: string; balances: HorizonBalance[] }>();
  const [ledgerError, setLedgerError] = useState('');
  const [network, setNetwork] = useState('');
  const horizonUrl = config?.horizonUrl;
  const issuer = config?.assetIssuer;

  useEffect(() => {
    if (!active || !address || !horizonUrl || !issuer) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
    setLedger(undefined);
    setLedgerError('');
    setNetwork('');
    void getNetworkDetails().then((details) => {
      if (controller.signal.aborted) return;
      setNetwork(details.error || !details.networkPassphrase ? 'Mở Freighter để kiểm tra mạng'
        : details.networkPassphrase === STELLAR_TESTNET_PASSPHRASE ? 'Stellar Testnet' : 'Chuyển Freighter sang Stellar Testnet');
    }).catch(() => {
      if (!controller.signal.aborted) setNetwork('Mở Freighter để kiểm tra mạng');
    });
    void fetch(horizonUrl.replace(/\/$/, '') + '/accounts/' + encodeURIComponent(address), { signal })
      .then(async (response) => {
        if (response.status === 404) return { balances: [] };
        if (!response.ok) throw new Error('Horizon unavailable');
        return await response.json() as { balances: HorizonBalance[] };
      })
      .then(({ balances }) => {
        if (!controller.signal.aborted) setLedger({ address, balances });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLedgerError('Chưa đọc được số dư Testnet. Hãy kiểm tra lại.');
      });
    return () => controller.abort();
  }, [active, address, horizonUrl, issuer, refresh]);

  const balances = ledger?.address === address ? ledger?.balances : undefined;
  const native = balances?.find(({ asset_type }) => asset_type === 'native');
  const trustline = balances?.find((balance) => balance.asset_code === 'TVND' && balance.asset_issuer === issuer);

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
        <>
          <details>
            <summary>Ví {address.slice(0, 6)}…{address.slice(-6)}</summary>
            <p className="wallet-address mono">{address}</p>
          </details>
          {config?.settlementMode === 'TESTNET' && issuer && (
            <div className="quote-preview">
              <h3>Chuẩn bị giao dịch TVND</h3>
              <dl>
                <dt>Mạng trong ví</dt><dd>{network || 'Đang kiểm tra…'}</dd>
                <dt>XLM thử nghiệm</dt><dd>{native ? native.balance + ' XLM' : balances ? 'Chưa có XLM' : '—'}</dd>
                <dt>Trustline TVND</dt><dd>{!balances ? '—' : address === issuer ? 'Ví nhà phát hành'
                  : !trustline ? 'Chưa có trustline đúng nhà phát hành'
                  : trustline.is_authorized === false ? 'Đang bị hạn chế' : 'Đã có'}</dd>
              </dl>
              {balances && (!native || Number(native.balance) === 0) &&
                <p>Dùng Friendbot để cấp XLM thử cho địa chỉ ví đã liên kết.</p>}
              {balances && address !== issuer && !trustline &&
                <p>Trong ví Testnet, thêm tài sản TVND của nhà phát hành <span className="wallet-address mono">{issuer}</span>.</p>}
              {ledgerError && <p role="alert">{ledgerError}</p>}
              {!balances && !ledgerError && <p role="status">Đang kiểm tra số dư trên Testnet…</p>}
              <button type="button" className="secondary" onClick={() => setRefresh((current) => current + 1)}>Kiểm tra lại ví</button>
            </div>
          )}
        </>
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
