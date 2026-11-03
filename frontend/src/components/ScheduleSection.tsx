import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  CourtAvailabilityDto,
  createBooking,
  fetchAvailability,
  formatSlotHours,
  getTodayInVietnam,
  UserDto,
} from '../api/client';

const SLOT_HOURS = Array.from({ length: 16 }, (_, idx) => idx + 6); // 6..21

interface ScheduleSectionProps {
  user: UserDto | null;
  onRequireLogin: () => void;
}

export function ScheduleSection({ user, onRequireLogin }: ScheduleSectionProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayInVietnam());
  const [courts, setCourts] = useState<CourtAvailabilityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selection, setSelection] = useState<{
    courtId: number;
    slotHours: number[];
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadSchedule = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const data = await fetchAvailability(date);
      setCourts(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được lịch sân.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSelection(null);
    void loadSchedule(selectedDate);
  }, [selectedDate, loadSchedule]);

  useEffect(() => {
    setSelection(null);
  }, [user?.id]);

  const isPastSlot = (dateStr: string, hour: number): boolean => {
    const slotStart = new Date(
      `${dateStr}T${String(hour).padStart(2, '0')}:00:00+07:00`,
    );
    return slotStart <= new Date();
  };

  const toggleSlot = (courtId: number, hour: number) => {
    if (user?.role === 'ADMIN') return;
    setFeedback(null);

    setSelection((prev) => {
      if (!prev || prev.courtId !== courtId) {
        return { courtId, slotHours: [hour] };
      }
      const exists = prev.slotHours.includes(hour);
      const nextHours = exists
        ? prev.slotHours.filter((h) => h !== hour)
        : [...prev.slotHours, hour].sort((a, b) => a - b);
      return nextHours.length > 0 ? { courtId, slotHours: nextHours } : null;
    });
  };

  const handleBook = async () => {
    if (!selection) return;
    if (!user) {
      onRequireLogin();
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await createBooking({
        courtId: selection.courtId,
        bookingDate: selectedDate,
        slotHours: selection.slotHours,
      });
      setSelection(null);
      await loadSchedule(selectedDate);
      setFeedback({
        type: 'success',
        text: `Đặt sân thành công (Đơn #${created.id} — Tổng ${created.totalPrice.toLocaleString('vi-VN')}đ).`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSelection(null);
        await loadSchedule(selectedDate);
      }
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Đặt sân thất bại.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCourt = selection
    ? courts.find((c) => c.id === selection.courtId) ?? null
    : null;

  return (
    <section>
      <div className="toolbar">
        <div>
          <h2 className="section-title">Lịch sân theo khung giờ (06:00 – 22:00)</h2>
          <p className="muted">
            {user?.role === 'ADMIN'
              ? 'Chế độ Quản lý sân: xem trực quan tình trạng kín/trống các sân trong ngày.'
              : 'Bấm chọn một hoặc nhiều ô giờ trống trên cùng một sân để đặt lịch.'}
          </p>
        </div>

        <div className="toolbar-controls">
          <label className="inline-label">
            <span>Ngày:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="btn-secondary"
            disabled={loading}
            onClick={() => void loadSchedule(selectedDate)}
          >
            Làm mới
          </button>
        </div>
      </div>

      <div className="legend">
        <span><i className="dot dot-free" /> Trống</span>
        {user?.role !== 'ADMIN' && (
          <span><i className="dot dot-selected" /> Đang chọn</span>
        )}
        <span><i className="dot dot-booked" /> Đã đặt</span>
        <span><i className="dot dot-disabled" /> Quá giờ / Bảo trì</span>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="muted">Đang tải lịch sân...</p>
      ) : courts.length === 0 ? (
        <p className="muted">Chưa có sân nào trong hệ thống.</p>
      ) : (
        <div className="table-scroll">
          <table className="schedule-table">
            <thead>
              <tr>
                <th className="sticky-col">Sân / Đơn giá</th>
                {SLOT_HOURS.map((hour) => (
                  <th key={hour}>{String(hour).padStart(2, '0')}h</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {courts.map((court) => {
                const isMaintenance = court.status === 'MAINTENANCE';
                return (
                  <tr key={court.id}>
                    <td className="sticky-col court-cell">
                      <strong>{court.name}</strong>
                      <div className="court-meta">
                        {court.pricePerHour.toLocaleString('vi-VN')}đ/h
                        {isMaintenance && (
                          <span className="status-pill status-cancelled">Bảo trì</span>
                        )}
                      </div>
                    </td>
                    {SLOT_HOURS.map((hour) => {
                      const isBooked = court.bookedHours.includes(hour);
                      const past = isPastSlot(selectedDate, hour);
                      const isSelected =
                        selection?.courtId === court.id &&
                        selection.slotHours.includes(hour);
                      const disabled =
                        isMaintenance || isBooked || past || user?.role === 'ADMIN';

                      let cls = 'slot-btn ';
                      if (isBooked) cls += 'slot-booked';
                      else if (isMaintenance || past) cls += 'slot-disabled';
                      else if (isSelected) cls += 'slot-selected';
                      else cls += 'slot-free';

                      return (
                        <td key={hour}>
                          <button
                            type="button"
                            className={cls}
                            disabled={disabled || submitting}
                            title={`${court.name} — ${hour}:00 đến ${hour + 1}:00`}
                            onClick={() => toggleSlot(court.id, hour)}
                          >
                            {isBooked ? 'Kín' : isMaintenance ? 'BT' : past ? '—' : isSelected ? 'Chọn' : 'Trống'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {user?.role !== 'ADMIN' && selection && selectedCourt && (
        <div className="booking-bar">
          <div>
            <strong>{selectedCourt.name}</strong> ({selectedDate}) — Khung giờ:{' '}
            <strong>{formatSlotHours(selection.slotHours)}</strong> | Tạm tính:{' '}
            <strong>
              {(selectedCourt.pricePerHour * selection.slotHours.length).toLocaleString('vi-VN')}đ
            </strong>
          </div>
          {user ? (
            <button
              type="button"
              className="btn-primary"
              disabled={submitting}
              onClick={() => void handleBook()}
            >
              {submitting ? 'Đang đặt sân...' : 'Xác nhận đặt sân'}
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onRequireLogin}>
              Đăng nhập để đặt sân
            </button>
          )}
        </div>
      )}
    </section>
  );
}
