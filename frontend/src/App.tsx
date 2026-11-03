import { useEffect, useState } from 'react';
import {
  clearStoredToken,
  fetchCurrentUser,
  fetchHealth,
  getStoredToken,
  UNAUTHORIZED_EVENT,
  UserDto,
} from './api/client';
import { AdminSection } from './components/AdminSection';
import { AuthSection } from './components/AuthSection';
import { MyBookingsSection } from './components/MyBookingsSection';
import { ScheduleSection } from './components/ScheduleSection';
import './App.css';

type TabKey = 'schedule' | 'my-bookings' | 'admin' | 'auth';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const [apiStatus, setApiStatus] = useState<string>('Đang kiểm tra kết nối API...');
  const [user, setUser] = useState<UserDto | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((res) => setApiStatus(`API sẵn sàng (${res.status})`))
      .catch(() => setApiStatus('Chưa kết nối được Backend (chạy pnpm dev:backend)'));

    if (getStoredToken()) {
      fetchCurrentUser()
        .then((res) => setUser(res.user))
        .catch(() => setUser(null));
    }
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setActiveTab((prev) =>
        prev === 'my-bookings' || prev === 'admin' ? 'schedule' : prev,
      );
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const handleAuthSuccess = (loggedInUser: UserDto) => {
    setUser(loggedInUser);
    setActiveTab(loggedInUser.role === 'ADMIN' ? 'admin' : 'schedule');
  };

  const handleLogout = () => {
    clearStoredToken();
    setUser(null);
    setActiveTab('schedule');
  };

  return (
    <div className="layout">
      <header className="header">
        <div>
          <h1 className="app-title">Đặt lịch sân cầu lông</h1>
          <span className="badge">{apiStatus}</span>
        </div>

        <div className="header-right">
          <nav className="nav">
            <button
              type="button"
              className={activeTab === 'schedule' ? 'active' : ''}
              onClick={() => setActiveTab('schedule')}
            >
              Lịch sân
            </button>

            {user?.role === 'CUSTOMER' && (
              <button
                type="button"
                className={activeTab === 'my-bookings' ? 'active' : ''}
                onClick={() => setActiveTab('my-bookings')}
              >
                Đơn của tôi
              </button>
            )}

            {user?.role === 'ADMIN' && (
              <button
                type="button"
                className={activeTab === 'admin' ? 'active' : ''}
                onClick={() => setActiveTab('admin')}
              >
                Quản lý sân
              </button>
            )}

            {!user && (
              <button
                type="button"
                className={activeTab === 'auth' ? 'active' : ''}
                onClick={() => setActiveTab('auth')}
              >
                Đăng nhập
              </button>
            )}
          </nav>

          {user && (
            <div className="user-bar">
              <span className="user-chip">
                {user.fullName}{' '}
                <small>({user.role === 'ADMIN' ? 'Quản lý' : 'Khách'})</small>
              </span>
              <button type="button" className="btn-secondary" onClick={handleLogout}>
                Đăng xuất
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
