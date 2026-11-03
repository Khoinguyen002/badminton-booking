import { FormEvent, useState } from 'react';
import {
  loginUser,
  registerCustomer,
  setStoredToken,
  UserDto,
} from '../api/client';

interface AuthSectionProps {
  onAuthSuccess: (user: UserDto) => void;
}

export function AuthSection({ onAuthSuccess }: AuthSectionProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result =
        mode === 'login'
          ? await loginUser({ email, password })
          : await registerCustomer({ fullName, email, password });

      setStoredToken(result.token);
      onAuthSuccess(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xác thực thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-box">
      <div className="mode-tabs">
        <button
          type="button"
          className={mode === 'login' ? 'active' : ''}
          onClick={() => switchMode('login')}
        >
          Đăng nhập
        </button>
        <button
          type="button"
          className={mode === 'register' ? 'active' : ''}
          onClick={() => switchMode('register')}
        >
          Đăng ký Khách hàng
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit} className="form-stack">
        {mode === 'register' && (
          <label className="field">
            <span>Họ và tên</span>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="Nguyễn Văn A"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            required
            maxLength={150}
            placeholder="ban@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Mật khẩu {mode === 'register' ? '(tối thiểu 6 ký tự)' : ''}</span>
          <input
            type="password"
            required
            minLength={mode === 'register' ? 6 : 1}
            maxLength={128}
            placeholder="••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting
            ? 'Đang xử lý...'
            : mode === 'login'
              ? 'Đăng nhập'
              : 'Tạo tài khoản'}
        </button>
      </form>

      <div className="hint-box">
        <strong>Tài khoản Quản lý sân mặc định (demo):</strong>{' '}
        <code>admin@badminton.local</code> / <code>admin123</code>
      </div>
    </section>
  );
}
