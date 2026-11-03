import { useEffect, useState } from 'react';
import { CourtDto, fetchCourts, fetchHealth } from './api/client';
import './App.css';

type TabKey = 'schedule' | 'my-bookings' | 'admin' | 'auth';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('schedule');
  const [apiStatus, setApiStatus] = useState<string>('Đang kiểm tra kết nối API...');
  const [courts, setCourts] = useState<CourtDto[]>([]);

  useEffect(() => {
    fetchHealth()
      .then((res) => setApiStatus(`API sẵn sàng (${res.status})`))
      .catch(() => setApiStatus('Chưa kết nối được Backend (chạy pnpm dev:backend)'));

    fetchCourts()
      .then(setCourts)
      .catch(() => setCourts([]));
  }, []);

  return (
    <div className="layout">
      <header className="header">
        <div>
          <h1 style={{ margin: 0, fontSize: '20px' }}>Đặt lịch sân cầu lông</h1>
          <span className="badge">{apiStatus}</span>
        </div>

        <nav className="nav">
          <button
            className={activeTab === 'schedule' ? 'active' : ''}
            onClick={() => setActiveTab('schedule')}
          >
            Lịch sân
          </button>
          <button
            className={activeTab === 'my-bookings' ? 'active' : ''}
            onClick={() => setActiveTab('my-bookings')}
          >
            Đơn của tôi
          </button>
          <button
            className={activeTab === 'admin' ? 'active' : ''}
            onClick={() => setActiveTab('admin')}
          >
            Quản lý sân
          </button>
          <button
            className={activeTab === 'auth' ? 'active' : ''}
            onClick={() => setActiveTab('auth')}
          >
            Đăng nhập
          </button>
        </nav>
      </header>

      <main className="card">
        {activeTab === 'schedule' && (
          <section>
            <h2 style={{ marginTop: 0 }}>Danh sách sân hiện có</h2>
            {courts.length === 0 ? (
              <p>Chưa có dữ liệu sân (hãy bật PostgreSQL và Backend để tải dữ liệu mẫu).</p>
            ) : (
              <ul>
                {courts.map((court) => (
                  <li key={court.id}>
                    <strong>{court.name}</strong> — {court.pricePerHour.toLocaleString('vi-VN')}đ/giờ ({court.status})
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {activeTab === 'my-bookings' && (
          <section>
            <h2 style={{ marginTop: 0 }}>Lịch sử đặt sân cá nhân</h2>
            <p>Khung màn hình xem và hủy đơn đặt sân của Customer.</p>
          </section>
        )}

        {activeTab === 'admin' && (
          <section>
            <h2 style={{ marginTop: 0 }}>Quản lý sân & Duyệt đơn (Admin)</h2>
            <p>Khung màn hình thêm/sửa sân và xử lý trạng thái đơn đặt.</p>
          </section>
        )}

        {activeTab === 'auth' && (
          <section>
            <h2 style={{ marginTop: 0 }}>Đăng nhập / Đăng ký</h2>
            <p>Khung màn hình xác thực người dùng.</p>
          </section>
        )}
      </main>
    </div>
  );
}
