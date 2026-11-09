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
import { MyBookingsSection } from './components/MyBookingsSection';
import { ScheduleSection } from './components/ScheduleSection';
import './App.css';

type TabKey = 'schedule' | 'my-bookings' | 'admin' | 'auth';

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
        <div className="brand-group">
          <span className="brand-subtitle">Badminton Court Club</span>
          <h1 className="app-title">Hệ thống Đặt lịch Sân cầu lông</h1>
        </div>

        <div className="header-right">
          <nav className="nav">
            <button
              type="button"
              className={activeTab === 'schedule' ? 'active' : ''}
              onClick={() => setActiveTab('schedule')}
            >
              Lịch sân theo giờ
            </button>

            {user?.role === 'CUSTOMER' && (
              <button
                type="button"
                className={activeTab === 'my-bookings' ? 'active' : ''}
                onClick={() => setActiveTab('my-bookings')}
              >
                Đơn đặt sân của tôi
              </button>
            )}

            {user?.role === 'ADMIN' && (
              <button
                type="button"
                className={activeTab === 'admin' ? 'active' : ''}
                onClick={() => setActiveTab('admin')}
              >
                Quản lý sân & Đơn đặt
              </button>
            )}

            {!user && (
              <button
                type="button"
                className={activeTab === 'auth' ? 'active' : ''}
                onClick={() => setActiveTab('auth')}
              >
                Đăng nhập / Đăng ký
              </button>
            )}
          </nav>

          {user && (
            <div className="user-bar">
              <span className="user-chip">
                {user.fullName}{' '}
                <small>{user.role === 'ADMIN' ? 'Quản lý sân' : 'Khách hàng'}</small>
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
