import { useState, type FormEvent } from 'react';
import type { Account, AccountRole, PublicAccountRole } from '@stellar-p2p/shared';
import { EyeIcon, EyeOffIcon } from './Icons.js';
import { fetchJson, message } from './sampleApi.js';

export const roleLabels: Record<AccountRole, string> = {
  BORROWER: 'Người vay',
  LENDER: 'Người cho vay',
  REVIEWER: 'Người duyệt',
  RISK_MANAGER: 'Quản lý rủi ro',
};

const roleDescriptions = {
  BORROWER: 'Nộp hồ sơ và đăng yêu cầu vay mẫu.',
  LENDER: 'Xem yêu cầu đã đăng, giữ chỗ và cấp vốn mẫu.',
};

export function AccountPanel({ apiBase, onSignedIn }: { apiBase: string; onSignedIn: (account: Account) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<PublicAccountRole>('BORROWER');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = mode === 'register' ? { username, password, role } : { username, password };
      const account = await fetchJson<Account>(apiBase + '/v1/auth/' + mode, payload);
      onSignedIn(account);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card sample-intake auth-card" id="tai-khoan" aria-labelledby="account-title">
      <div className="auth-switch" aria-label="Thao tác tài khoản">
        <button type="button" className={mode === 'login' ? '' : 'secondary'} aria-pressed={mode === 'login'} disabled={busy}
          onClick={() => { setMode('login'); setError(''); }}>Đăng nhập</button>
        <button type="button" className={mode === 'register' ? '' : 'secondary'} aria-pressed={mode === 'register'} disabled={busy}
          onClick={() => { setMode('register'); setError(''); }}>Đăng ký</button>
      </div>
      <h2 id="account-title">{mode === 'login' ? 'Đăng nhập vào Stellar' : 'Tạo tài khoản'}</h2>
      {mode === 'login' && <p>Đăng nhập bằng tài khoản người vay, người cho vay hoặc tài khoản nhân viên được cấp.</p>}
      <form onSubmit={(event) => void submit(event)}>
        {mode === 'register' && (
          <fieldset className="role-options">
            <legend>Bạn muốn làm gì?</legend>
            {(['BORROWER', 'LENDER'] as const).map((item) => (
              <label key={item} className="role-option">
                <input type="radio" name="role" value={item} checked={role === item} onChange={() => setRole(item)} />
                <span><strong>{roleLabels[item]}</strong><small>{roleDescriptions[item]}</small></span>
              </label>
            ))}
          </fieldset>
        )}
        <label>Tên đăng nhập
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username"
            required minLength={3} maxLength={32} pattern={'[A-Za-z0-9][A-Za-z0-9._\\-]{2,31}'} autoCapitalize="none" />
          {mode === 'register' && <small>Dùng 3–32 ký tự, gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.</small>}
        </label>
        <label>Mật khẩu
          <div className="password-input-wrap">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              required
              minLength={mode === 'register' ? 10 : 1}
              maxLength={128}
            />
            <button
              type="button"
              className="password-eye-btn"
              onClick={() => setShowPassword((current) => !current)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {mode === 'register' && (
            <small>Dùng ít nhất 10 ký tự ({password.length}/10).</small>
          )}
        </label>
        {error && <p role="alert" className="pill pill-err">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
      </form>
      {mode === 'register' && <p>Nhóm dự án cấp riêng tài khoản người duyệt.</p>}
    </section>
  );
}
