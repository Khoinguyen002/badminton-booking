import { useCallback, useEffect, useState } from 'react';
import {
  BookingListItemDto,
  BookingStatus,
  fetchBookings,
  formatSlotHours,
  updateBookingStatus,
} from '../api/client';

const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

function canCustomerCancel(booking: BookingListItemDto): boolean {
  if (booking.status !== 'PENDING' && booking.status !== 'CONFIRMED') {
    return false;
  }
  const earliest = Math.min(...booking.slotHours);
  const start = new Date(
    `${booking.bookingDate}T${String(earliest).padStart(2, '0')}:00:00+07:00`,
  );
  return new Date() < start;
}

export function MyBookingsSection() {
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMyBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBookings();
      setBookings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách đơn.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyBookings();
  }, [loadMyBookings]);

  const handleCancel = async (bookingId: number) => {
    setBusyId(bookingId);
    setError(null);
    try {
      await updateBookingStatus(bookingId, 'CANCEL');
      await loadMyBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hủy đơn.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section>
      <div className="toolbar">
        <div>
          <h2 className="section-title">Đơn đặt sân của tôi</h2>
          <p className="muted">
            Bạn có thể chủ động hủy các đơn Chờ xác nhận / Đã xác nhận trước giờ bắt đầu chơi.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={() => void loadMyBookings()}
        >
          Làm mới
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p className="muted">Đang tải lịch sử đặt sân...</p>
      ) : bookings.length === 0 ? (
        <p className="muted">Bạn chưa có đơn đặt sân nào.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Sân</th>
                <th>Ngày chơi</th>
                <th>Khung giờ</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td>#{b.id}</td>
                  <td><strong>{b.courtName}</strong></td>
                  <td>{b.bookingDate}</td>
                  <td>{formatSlotHours(b.slotHours)}</td>
                  <td>{b.totalPrice.toLocaleString('vi-VN')}đ</td>
                  <td>
                    <span className={`status-pill status-${b.status.toLowerCase()}`}>
                      {STATUS_LABELS[b.status]}
                    </span>
                  </td>
                  <td>
                    {canCustomerCancel(b) ? (
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={busyId === b.id}
                        onClick={() => void handleCancel(b.id)}
                      >
                        {busyId === b.id ? 'Đang hủy...' : 'Hủy đơn'}
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
