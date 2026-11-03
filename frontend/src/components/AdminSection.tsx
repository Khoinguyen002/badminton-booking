import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BookingAction,
  BookingListItemDto,
  BookingStatus,
  CourtDto,
  CourtStatus,
  createCourt,
  fetchBookings,
  fetchCourts,
  formatSlotHours,
  updateBookingStatus,
  updateCourt,
} from '../api/client';

const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function AdminSection() {
  const [courts, setCourts] = useState<CourtDto[]>([]);
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [filterDate, setFilterDate] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('80000');
  const [editingCourt, setEditingCourt] = useState<CourtDto | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadData = useCallback(async (date: string) => {
    try {
      const [courtList, bookingList] = await Promise.all([
        fetchCourts(),
        fetchBookings(date || undefined),
      ]);
      setCourts(courtList);
      setBookings(bookingList);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu quản trị.',
      });
    }
  }, []);

  useEffect(() => {
    void loadData(filterDate);
  }, [filterDate, loadData]);

  const handleAddCourt = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create-court');
    setFeedback(null);
    try {
      await createCourt({
        name: newName,
        pricePerHour: Number(newPrice),
        status: 'ACTIVE',
      });
      setNewName('');
      await loadData(filterDate);
      setFeedback({ type: 'success', text: 'Đã thêm sân mới thành công.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Thêm sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveCourt = async (court: CourtDto, nextStatus?: CourtStatus) => {
    setBusyKey(`court-${court.id}`);
    setFeedback(null);
    try {
      await updateCourt(court.id, {
        name: court.name,
        pricePerHour: Number(court.pricePerHour),
        status: nextStatus ?? court.status,
      });
      setEditingCourt(null);
      await loadData(filterDate);
      setFeedback({ type: 'success', text: `Đã cập nhật "${court.name}".` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBookingAction = async (bookingId: number, action: BookingAction) => {
    setBusyKey(`booking-${bookingId}`);
    setFeedback(null);
    try {
      await updateBookingStatus(bookingId, action);
      await loadData(filterDate);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật trạng thái đơn thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="admin-stack">
      {feedback && (
        <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {feedback.text}
        </div>
      )}

      <div>
        <h2 className="section-title">1. Quản lý danh sách sân & Đơn giá</h2>
        <form onSubmit={handleAddCourt} className="inline-form">
          <input
            type="text"
            required
            placeholder="Tên sân mới (VD: Sân 4)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <input
            type="number"
            required
            min={1000}
            step={1000}
            placeholder="Giá/giờ (VNĐ)"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={busyKey === 'create-court'}
          >
            + Thêm sân
          </button>
        </form>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Tên sân</th>
                <th>Đơn giá / giờ</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {courts.map((c) => {
                const isEditing = editingCourt?.id === c.id;
                const isBusy = busyKey === `court-${c.id}`;
                return (
                  <tr key={c.id}>
                    <td>#{c.id}</td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingCourt.name}
                          onChange={(e) =>
                            setEditingCourt({ ...editingCourt, name: e.target.value })
                          }
                        />
                      ) : (
                        <strong>{c.name}</strong>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="number"
                          min={1000}
                          step={1000}
                          value={editingCourt.pricePerHour}
                          onChange={(e) =>
                            setEditingCourt({
                              ...editingCourt,
                              pricePerHour: Number(e.target.value),
                            })
                          }
                        />
                      ) : (
                        `${c.pricePerHour.toLocaleString('vi-VN')}đ`
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${c.status === 'ACTIVE' ? 'status-confirmed' : 'status-cancelled'}`}
                      >
                        {c.status === 'ACTIVE' ? 'Hoạt động' : 'Bảo trì'}
                      </span>
                    </td>
                    <td className="action-group">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleSaveCourt(editingCourt)}
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => setEditingCourt(null)}
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={isBusy}
                            onClick={() => setEditingCourt(c)}
                          >
                            Sửa giá/tên
                          </button>
                          <button
                            type="button"
                            className={c.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}
                            disabled={isBusy}
                            onClick={() =>
                              void handleSaveCourt(
                                c,
                                c.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE',
                              )
                            }
                          >
                            {c.status === 'ACTIVE' ? 'Bật bảo trì' : 'Mở lại sân'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <hr className="divider" />

      <div>
        <div className="toolbar">
          <h2 className="section-title">2. Quản lý & Xử lý đơn đặt sân</h2>
          <div className="toolbar-controls">
            <label className="inline-label">
              <span>Lọc ngày:</span>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
              />
            </label>
            {filterDate && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setFilterDate('')}
              >
                Tất cả ngày
              </button>
            )}
          </div>
        </div>

        {bookings.length === 0 ? (
          <p className="muted">Không có đơn đặt sân nào khớp bộ lọc.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Khách hàng</th>
                  <th>Sân</th>
                  <th>Ngày</th>
                  <th>Khung giờ</th>
                  <th>Tổng tiền</th>
                  <th>Trạng thái</th>
                  <th>Xử lý</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => {
                  const isBusy = busyKey === `booking-${b.id}`;
                  return (
                    <tr key={b.id}>
                      <td>#{b.id}</td>
                      <td>
                        <strong>{b.customerName}</strong>
                        <div className="court-meta">{b.customerEmail}</div>
                      </td>
                      <td>{b.courtName}</td>
                      <td>{b.bookingDate}</td>
                      <td>{formatSlotHours(b.slotHours)}</td>
                      <td>{b.totalPrice.toLocaleString('vi-VN')}đ</td>
                      <td>
                        <span className={`status-pill status-${b.status.toLowerCase()}`}>
                          {STATUS_LABELS[b.status]}
                        </span>
                      </td>
                      <td className="action-group">
                        {b.status === 'PENDING' && (
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleBookingAction(b.id, 'CONFIRM')}
                          >
                            Xác nhận
                          </button>
                        )}
                        {b.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleBookingAction(b.id, 'COMPLETE')}
                          >
                            Hoàn thành
                          </button>
                        )}
                        {(b.status === 'PENDING' || b.status === 'CONFIRMED') ? (
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={isBusy}
                            onClick={() => void handleBookingAction(b.id, 'CANCEL')}
                          >
                            Hủy
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
