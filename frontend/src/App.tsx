import { useEffect, useState } from 'react';
import {
  clearStoredToken,
  fetchCurrentUser,
  getStoredToken,
  UNAUTHORIZED_EVENT,
  UserDto,
} from './api/client';
import { AdminSection } from './components/AdminSection';
import { AuthSection } from './components/AuthSection';
import {
  BrandShuttlecockIcon,
  CalendarIcon,
  KeyIcon,
  LogoutIcon,
  SlidersIcon,
  TicketIcon,
  UserIcon,
} from './components/icons';
import { MyBookingsSection } from './components/MyBookingsSection';
import { ScheduleSection } from './components/ScheduleSection';
import './App.css';

type TabKey = 'schedule' | 'my-bookings' | 'admin' | 'auth';

/**
 * Thành phần gốc của ứng dụng Frontend:
 * - Tự động khôi phục phiên đăng nhập từ JWT lưu trong `localStorage`.
 * - Lắng nghe sự kiện `UNAUTHORIZED_EVENT` (401) để tự động đăng xuất an toàn.
 * - Điều hướng 4 tab cốt lõi theo vai trò người dùng (`CUSTOMER`, `ADMIN` hoặc khách vãng lai).
 */
export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const [user, setUser] = useState<UserDto | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      fetchCurrentUser()
        .then((res) => setUser(res.user))
        .catch(() => setUser(null));
    }
  }, []);

  useEffect(() => {
    /** Tự động đăng xuất và đưa về tab Lịch sân nếu đang ở tab yêu cầu xác thực. */
    const handleUnauthorized = () => {
      setUser(null);
      setActiveTab((prev) =>
        prev === 'my-bookings' || prev === 'admin' ? 'schedule' : prev,
      );
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  /** Cập nhật người dùng và điều hướng tab mặc định tương ứng với vai trò. */
  const handleAuthSuccess = (loggedInUser: UserDto) => {
    setUser(loggedInUser);
    setActiveTab(loggedInUser.role === 'ADMIN' ? 'admin' : 'schedule');
  };

  /** Xóa JWT khỏi trình duyệt và đưa người dùng về màn hình Lịch sân. */
  const handleLogout = () => {
    clearStoredToken();
    setUser(null);
    setActiveTab('schedule');
  };

  return (
    <div className="layout">
      <header className="header">
        <div className="brand-group">
          <div className="brand-logo-badge" aria-hidden="true">
            <BrandShuttlecockIcon size={26} />
          </div>
          <div>
            <span className="brand-subtitle">Badminton Court Club</span>
            <h1 className="app-title">Hệ thống Đặt lịch Sân cầu lông</h1>
          </div>
        </div>

        <div className="header-right">
          <nav className="nav" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schedule'}
              className={activeTab === 'schedule' ? 'active' : ''}
              onClick={() => setActiveTab('schedule')}
            >
              <CalendarIcon size={16} />
              <span>Lịch sân theo giờ</span>
            </button>

            {user?.role === 'CUSTOMER' && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'my-bookings'}
                className={activeTab === 'my-bookings' ? 'active' : ''}
                onClick={() => setActiveTab('my-bookings')}
              >
                <TicketIcon size={16} />
                <span>Đơn đặt sân của tôi</span>
              </button>
            )}

            {user?.role === 'ADMIN' && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'admin'}
                className={activeTab === 'admin' ? 'active' : ''}
                onClick={() => setActiveTab('admin')}
              >
                <SlidersIcon size={16} />
                <span>Quản lý sân &amp; Đơn đặt</span>
              </button>
            )}

            {!user && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'auth'}
                className={activeTab === 'auth' ? 'active' : ''}
                onClick={() => setActiveTab('auth')}
              >
                <KeyIcon size={16} />
                <span>Đăng nhập / Đăng ký</span>
              </button>
            )}
          </nav>

          {user && (
            <div className="user-bar">
              <span className="user-chip">
                <UserIcon size={14} />
                <span>{user.fullName}</span>
                <small>{user.role === 'ADMIN' ? 'Quản lý sân' : 'Khách hàng'}</small>
              </span>
              <button type="button" className="btn-secondary btn-logout" onClick={handleLogout}>
                <LogoutIcon size={14} />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="card">
        {activeTab === 'schedule' && (
          <ScheduleSection
            user={user}
            onRequireLogin={() => setActiveTab('auth')}
          />
        )}

        {activeTab === 'my-bookings' && user?.role === 'CUSTOMER' && (
          <MyBookingsSection />
        )}

        {activeTab === 'admin' && user?.role === 'ADMIN' && <AdminSection />}

        {activeTab === 'auth' && !user && (
          <AuthSection onAuthSuccess={handleAuthSuccess} />
        )}
      </main>
    </div>
  );
}
