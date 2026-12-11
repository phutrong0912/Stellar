import { useState } from 'react';
import { getNetworkDetails, isConnected, requestAccess, signMessage } from '@stellar/freighter-api';
import { STELLAR_TESTNET_PASSPHRASE } from '@stellar-p2p/shared';
import { fetchJson } from './sampleApi.js';

export function WalletPanel({ apiBase, address, onLinked }: {
  apiBase: string;
  address: string | null;
  onLinked: (address: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showInstall, setShowInstall] = useState(false);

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
        <details>
          <summary>Xem địa chỉ đã liên kết</summary>
          <p className="wallet-address mono">{address}</p>
        </details>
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
