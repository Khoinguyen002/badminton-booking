import { FormEvent, useState } from 'react';
import {
  loginUser,
  registerCustomer,
  setStoredToken,
  UserDto,
} from '../api/client';
import { KeyIcon, UserIcon } from './icons';

interface AuthSectionProps {
  onAuthSuccess: (user: UserDto) => void;
}

/**
 * Màn hình Đăng nhập / Đăng ký tài khoản Khách hàng mới.
 */
export function AuthSection({ onAuthSuccess }: AuthSectionProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Chuyển đổi giữa chế độ đăng nhập và đăng ký, đồng thời xóa thông báo lỗi cũ. */
  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
  };

  /** Gửi biểu mẫu xác thực lên API, lưu JWT và thông báo cho component cha `App`. */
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
      setError(err instanceof Error ? err.message : 'Xác thực tài khoản thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-box">
      <div className="mode-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'active' : ''}
          onClick={() => switchMode('login')}
        >
          <KeyIcon size={15} />
          <span>Đăng nhập tài khoản</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? 'active' : ''}
          onClick={() => switchMode('register')}
        >
          <UserIcon size={15} />
          <span>Đăng ký khách hàng mới</span>
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit} className="form-stack">
        {mode === 'register' && (
          <label className="field">
            <span>Họ và tên khách hàng</span>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="Ví dụ: Nguyễn Văn A"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>
        )}

        <label className="field">
          <span>Địa chỉ Email</span>
          <input
            type="email"
            required
            maxLength={150}
            placeholder="khachhang@example.com"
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
            placeholder="Nhập mật khẩu của bạn"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting
            ? 'Đang xử lý...'
            : mode === 'login'
              ? 'Đăng nhập vào hệ thống'
              : 'Hoàn tất đăng ký tài khoản'}
        </button>
      </form>

      <div className="hint-box">
        <strong>Tài khoản Quản lý sân mẫu (dùng để kiểm thử):</strong>{' '}
        <code>admin@badminton.local</code> / <code>admin123</code>
      </div>
    </section>
  );
}
