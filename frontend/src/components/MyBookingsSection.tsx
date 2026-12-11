import { useCallback, useEffect, useState } from 'react';
import {
  BookingListItemDto,
  BookingStatus,
  fetchBookings,
  formatSlotHours,
  updateBookingStatus,
} from '../api/client';
import { MapPinIcon } from './icons';

const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

/** Kiểm tra Khách hàng có thể chủ động hủy đơn (đơn chưa kết thúc và trước giờ chơi sớm nhất). */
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

/**
 * Màn hình "Đơn đặt sân của tôi" dành cho Khách hàng (`CUSTOMER`):
 * Hiển thị lịch sử đặt sân và cho phép hủy đơn hợp lệ trước giờ bắt đầu chơi.
 */
export function MyBookingsSection() {
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Tải danh sách đơn đặt sân thuộc tài khoản khách hàng đang đăng nhập. */
  const loadMyBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBookings();
      setBookings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách đơn đặt sân.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyBookings();
  }, [loadMyBookings]);

  /** Gửi yêu cầu hủy đơn lên Backend (`PATCH /api/bookings/:id/status`) và nạp lại danh sách. */
  const handleCancel = async (bookingId: number) => {
    setBusyId(bookingId);
    setError(null);
    try {
      await updateBookingStatus(bookingId, 'CANCEL');
      await loadMyBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể hủy đơn đặt sân.');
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
            Khách hàng có thể chủ động hủy các đơn ở trạng thái Chờ xác nhận hoặc Đã xác nhận trước giờ bắt đầu chơi.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading}
          onClick={() => void loadMyBookings()}
        >
          Làm mới danh sách
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading && bookings.length === 0 ? (
        <div className="table-scroll" aria-busy="true">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Điểm sân / Sân cầu lông</th>
                <th>Ngày đặt</th>
                <th>Khung giờ</th>
                <th>Tổng thanh toán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3].map((rowIdx) => (
                <tr key={rowIdx}>
                  <td><span className="skeleton-box skeleton-cell-sm" /></td>
                  <td><span className="skeleton-box skeleton-cell-lg" /></td>
                  <td><span className="skeleton-box skeleton-cell-md" /></td>
                  <td><span className="skeleton-box skeleton-cell-md" /></td>
                  <td><span className="skeleton-box skeleton-cell-md" /></td>
                  <td><span className="skeleton-box skeleton-cell-sm" /></td>
                  <td><span className="skeleton-box skeleton-cell-sm" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : bookings.length === 0 ? (
        <p className="muted">Bạn chưa có đơn đặt sân nào.</p>
      ) : (
        <div className={`table-scroll ${loading ? 'is-refreshing' : ''}`} aria-busy={loading}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Điểm sân / Sân cầu lông</th>
                <th>Ngày đặt</th>
                <th>Khung giờ</th>
                <th>Tổng thanh toán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td><strong>#{b.id}</strong></td>
                  <td>
                    <div>
                      <span className="cluster-badge">{b.clusterName}</span>{' '}
                      <strong>{b.courtName}</strong>
                    </div>
                    {(b.locationDetail || b.clusterAddress) && (
                      <div className="court-meta">
                        <MapPinIcon size={13} className="meta-pin-icon" />
                        <span>
                          {b.locationDetail ? `${b.locationDetail} • ` : ''}
                          {b.clusterAddress}
                        </span>
                      </div>
                    )}
                  </td>
                  <td>{b.bookingDate}</td>
                  <td>{formatSlotHours(b.slotHours)}</td>
                  <td><strong>{b.totalPrice.toLocaleString('vi-VN')} VNĐ</strong></td>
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
                        {busyId === b.id ? 'Đang hủy đơn...' : 'Hủy đơn đặt'}
                      </button>
                    ) : (
                      <span className="muted">Không khả dụng</span>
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
