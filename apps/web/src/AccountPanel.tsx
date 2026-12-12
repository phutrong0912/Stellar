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
  BORROWER: 'Nộp hồ sơ dòng tiền, nhận điểm tín nhiệm SBT và đăng yêu cầu vay.',
  LENDER: 'Xem hồ sơ tín nhiệm đã xác minh, giữ chỗ và cấp vốn qua Soroban Escrow.',
};

export function AccountPanel({ apiBase, onSignedIn }: { apiBase: string; onSignedIn: (account: Account) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<PublicAccountRole>('BORROWER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (!agreedTerms) {
        setError('Hãy xác nhận đồng ý điều khoản bản thử nghiệm để tạo tài khoản.');
        return;
      }
    }
    setBusy(true);
    try {
      const payload = mode === 'register' ? { username, password, role } : { username, password };
      const account = await fetchJson<Account>(apiBase + '/v1/auth/' + mode, payload);
      if (mode === 'register' && (fullName.trim() || email.trim() || phone.trim())) {
        try {
          localStorage.setItem(
            `stellar_profile_${account.username}`,
            JSON.stringify({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim() }),
          );
        } catch {
          // Ignore storage restrictions.
        }
      }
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
      <h2 id="account-title">{mode === 'login' ? 'Đăng nhập vào Stellar' : 'Tạo tài khoản mới'}</h2>
      {mode === 'login' ? (
        <p>Đăng nhập bằng tài khoản người vay, người cho vay hoặc tài khoản nhân viên được cấp.</p>
      ) : (
        <p>Điền thông tin đăng ký tài khoản thử nghiệm. Dữ liệu cá nhân chỉ lưu off-chain, không ghi lên chuỗi.</p>
      )}
      <form onSubmit={(event) => void submit(event)}>
        {mode === 'register' && (
          <>
            <fieldset className="role-options">
              <legend>Bạn muốn tham gia với vai trò nào?</legend>
              {(['BORROWER', 'LENDER'] as const).map((item) => (
                <label key={item} className="role-option">
                  <input type="radio" name="role" value={item} checked={role === item} onChange={() => setRole(item)} />
                  <span><strong>{roleLabels[item]}</strong><small>{roleDescriptions[item]}</small></span>
                </label>
              ))}
            </fieldset>
            <label>Họ và tên (dữ liệu thử nghiệm)
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                placeholder="Ví dụ: Nguyễn Minh An"
                required
                minLength={2}
                maxLength={80}
              />
            </label>
            <div className="auth-contact-grid">
              <label>Email liên hệ
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="demo@example.com"
                  required
                  maxLength={100}
                />
              </label>
              <label>Số điện thoại
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                  placeholder="0900 000 000"
                  pattern={'[0-9+\\s().-]{9,15}'}
                  required
                />
              </label>
            </div>
          </>
        )}
        <label>Tên đăng nhập
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username"
            placeholder={mode === 'register' ? 'vi-du.nguoi-vay' : ''}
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
        {mode === 'register' && (
          <>
            <label>Xác nhận mật khẩu
              <div className="password-input-wrap">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-pressed={showConfirmPassword}
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  title={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                >
                  {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {confirmPassword.length > 0 && confirmPassword !== password && (
                <small className="field-mismatch">Mật khẩu xác nhận chưa khớp.</small>
              )}
            </label>
            <label className="auth-consent">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(event) => setAgreedTerms(event.target.checked)}
                required
              />
              <span>Tôi xác nhận dùng dữ liệu thử nghiệm phi cá nhân và đồng ý với cơ chế lưu hồ sơ off-chain trên Stellar Testnet.</span>
            </label>
          </>
        )}
        {error && <p role="alert" className="pill pill-err">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
      </form>
      {mode === 'register' && <p><small>Tài khoản nhân viên duyệt hồ sơ và quản lý rủi ro được cấp riêng qua lệnh nội bộ.</small></p>}
    </section>
  );
}
