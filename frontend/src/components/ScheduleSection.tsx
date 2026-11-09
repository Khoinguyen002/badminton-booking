import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiError,
  CourtAvailabilityDto,
  createBatchBookings,
  fetchAvailability,
  formatCompactVnd,
  formatSlotHours,
  getCourtMinPrice,
  getCourtReferencePrice,
  getCourtSlotPrice,
  getSlotPriceTrend,
  getTodayInVietnam,
  SLOT_HOURS,
  UserDto,
} from '../api/client';
import { DatePicker } from './DatePicker';

interface ScheduleSectionProps {
  user: UserDto | null;
  onRequireLogin: () => void;
}

export function ScheduleSection({ user, onRequireLogin }: ScheduleSectionProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayInVietnam());
  const [selectedCluster, setSelectedCluster] = useState<string>('ALL');
  const [courts, setCourts] = useState<CourtAvailabilityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Map courtId -> danh sách các giờ đã chọn (cho phép chọn nhiều sân + nhiều khung giờ cùng lúc)
  const [selections, setSelections] = useState<Record<number, number[]>>({});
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
    setSelections({});
    void loadSchedule(selectedDate);
  }, [selectedDate, loadSchedule]);

  useEffect(() => {
    setSelections({});
  }, [user?.id]);

  const clusters = useMemo(() => {
    const names = Array.from(new Set(courts.map((c) => c.clusterName)));
    return names;
  }, [courts]);

  useEffect(() => {
    if (selectedCluster !== 'ALL' && !clusters.includes(selectedCluster)) {
      setSelectedCluster('ALL');
    }
  }, [clusters, selectedCluster]);

  const visibleCourts = useMemo(() => {
    if (selectedCluster === 'ALL') return courts;
    return courts.filter((c) => c.clusterName === selectedCluster);
  }, [courts, selectedCluster]);

  const groupedVisibleCourts = useMemo(() => {
    const groups: {
      clusterId: number;
      clusterName: string;
      clusterAddress: string;
      clusterDescription: string;
      items: CourtAvailabilityDto[];
    }[] = [];
    for (const court of visibleCourts) {
      const last = groups[groups.length - 1];
      if (!last || last.clusterId !== court.clusterId) {
        groups.push({
          clusterId: court.clusterId,
          clusterName: court.clusterName,
          clusterAddress: court.clusterAddress,
          clusterDescription: court.clusterDescription,
          items: [court],
        });
      } else {
        last.items.push(court);
      }
    }
    return groups;
  }, [visibleCourts]);

  const isPastSlot = (dateStr: string, hour: number): boolean => {
    const slotStart = new Date(
      `${dateStr}T${String(hour).padStart(2, '0')}:00:00+07:00`,
    );
    return slotStart <= new Date();
  };

  const toggleSlot = (courtId: number, hour: number) => {
    if (user?.role === 'ADMIN') return;
    setFeedback(null);

    setSelections((prev) => {
      const currentHours = prev[courtId] ?? [];
      const exists = currentHours.includes(hour);
      const nextHours = exists
        ? currentHours.filter((h) => h !== hour)
        : [...currentHours, hour].sort((a, b) => a - b);

      const next = { ...prev };
      if (nextHours.length > 0) {
        next[courtId] = nextHours;
      } else {
        delete next[courtId];
      }
      return next;
    });
  };

  const removeCourtSelection = (courtId: number) => {
    setSelections((prev) => {
      const next = { ...prev };
      delete next[courtId];
      return next;
    });
  };

  const selectedSummary = useMemo(() => {
    const entries: {
      court: CourtAvailabilityDto;
      slotHours: number[];
      subtotal: number;
      avgBaselineSubtotal: number;
    }[] = [];

    let grandTotal = 0;
    let grandAvgBaseline = 0;
    let totalSlots = 0;

    for (const court of courts) {
      const hours = selections[court.id];
      if (!hours || hours.length === 0) continue;

      const refPrice = getCourtReferencePrice(court);
      const subtotal = hours.reduce(
        (sum, h) => sum + getCourtSlotPrice(court, h),
        0,
      );
      const avgBaselineSubtotal = refPrice * hours.length;

      entries.push({
        court,
        slotHours: hours,
        subtotal,
        avgBaselineSubtotal,
      });

      grandTotal += subtotal;
      grandAvgBaseline += avgBaselineSubtotal;
      totalSlots += hours.length;
    }

    const diffAmount = grandTotal - grandAvgBaseline;
    const diffPct =
      grandAvgBaseline > 0
        ? Math.round((diffAmount / grandAvgBaseline) * 100)
        : 0;

    return {
      entries,
      grandTotal,
      grandAvgBaseline,
      diffAmount,
      diffPct,
      totalSlots,
    };
  }, [courts, selections]);

  const handleBook = async () => {
    if (selectedSummary.entries.length === 0) return;
    if (!user) {
      onRequireLogin();
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const createdList = await createBatchBookings({
        bookingDate: selectedDate,
        selections: selectedSummary.entries.map((item) => ({
          courtId: item.court.id,
          slotHours: item.slotHours,
        })),
      });
      setSelections({});
      await loadSchedule(selectedDate);
      const orderCodes = createdList.map((b) => `#${b.id}`).join(', ');
      const totalPaid = createdList.reduce((sum, b) => sum + b.totalPrice, 0);
      setFeedback({
        type: 'success',
        text: `Đặt thành công ${createdList.length} sân (Mã đơn: ${orderCodes} — Tổng thanh toán: ${totalPaid.toLocaleString('vi-VN')}đ).`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSelections({});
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

  return (
    <section>
      <div className="toolbar">
        <div>
          <h2 className="section-title">Lịch sân & Giá theo khung giờ</h2>
          <p className="muted">
            {user?.role === 'ADMIN'
              ? 'Xem tình trạng các cụm sân và biến động giá theo khung giờ trong ngày.'
              : 'Có thể chọn cùng lúc nhiều sân và nhiều khung giờ. Khung giờ bằng giá gốc sẽ không hiện badge; giờ ưu đãi hiện chấm xanh và giờ cao điểm hiện chấm đỏ ở góc trên phải.'}
          </p>
        </div>

        <div className="toolbar-controls">
          <div className="inline-label">
            <span>Ngày đặt sân:</span>
            <DatePicker
              value={selectedDate}
              onChange={(nextDate) => {
                if (nextDate) setSelectedDate(nextDate);
              }}
            />
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={loading}
            onClick={() => void loadSchedule(selectedDate)}
          >
            Làm mới dữ liệu
          </button>
        </div>
      </div>

      {(loading || visibleCourts.length > 0) && (
        <div className="scoreboard-strip">
          <div className="stat-tile">
            <div className="stat-label">Sân đang hoạt động</div>
            <div className="stat-value">
              {loading && courts.length === 0 ? (
                <span className="skeleton-box skeleton-stat" />
              ) : (
                `${visibleCourts.filter((c) => c.status === 'ACTIVE').length} / ${visibleCourts.length} sân`
              )}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-label">Khung giờ còn trống trong ngày</div>
            <div className="stat-value">
              {loading ? (
                <span className="skeleton-box skeleton-stat" />
              ) : (
                <>
                  {visibleCourts.reduce((acc, court) => {
                    if (court.status !== 'ACTIVE') return acc;
                    const freeCount = SLOT_HOURS.filter(
                      (h) => !court.bookedHours.includes(h) && !isPastSlot(selectedDate, h),
                    ).length;
                    return acc + freeCount;
                  }, 0)}{' '}
                  khung giờ
                </>
              )}
            </div>
          </div>
          <div className="stat-tile stat-tile-highlight">
            <div className="stat-label">Lựa chọn hiện tại</div>
            <div className="stat-value">
              {selectedSummary.entries.length > 0
                ? `${selectedSummary.entries.length} sân • ${selectedSummary.totalSlots} giờ (${selectedSummary.grandTotal.toLocaleString('vi-VN')} VNĐ)`
                : 'Chưa chọn khung giờ'}
            </div>
          </div>
        </div>
      )}

      {loading && courts.length === 0 ? (
        <div className="cluster-tabs" aria-hidden="true">
          <span className="skeleton-box skeleton-pill" />
          <span className="skeleton-box skeleton-pill" />
          <span className="skeleton-box skeleton-pill" />
        </div>
      ) : (
        clusters.length > 0 && (
          <div className="cluster-tabs" role="tablist" aria-label="Bộ lọc cụm sân">
            <button
              type="button"
              className={selectedCluster === 'ALL' ? 'active' : ''}
              onClick={() => setSelectedCluster('ALL')}
            >
              Tất cả cụm sân ({courts.length})
            </button>
            {clusters.map((cluster) => {
              const count = courts.filter((c) => c.clusterName === cluster).length;
              return (
                <button
                  key={cluster}
                  type="button"
                  className={selectedCluster === cluster ? 'active' : ''}
                  onClick={() => setSelectedCluster(cluster)}
                >
                  {cluster} ({count})
                </button>
              );
            })}
          </div>
        )
      )}

      <div className="legend">
        <span><i className="dot dot-free" /> Trống (Giá chuẩn)</span>
        {user?.role !== 'ADMIN' && (
          <span><i className="dot dot-selected" /> Đang chọn (chọn được nhiều sân)</span>
        )}
        <span><i className="dot dot-booked" /> Đã đặt</span>
        <span><i className="dot dot-disabled" /> Không khả dụng</span>
        <span>
          <span className="slot-corner-badge slot-corner-down legend-corner-badge" aria-hidden="true">
            <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
              <path d="M6 2.5V9.5M6 9.5L3 6.5M6 9.5L9 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Giảm giá (thấp hơn giá gốc)
        </span>
        <span>
          <span className="slot-corner-badge slot-corner-up legend-corner-badge" aria-hidden="true">
            <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
              <path d="M6 9.5V2.5M6 2.5L3 5.5M6 2.5L9 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Giờ cao điểm (cao hơn giá gốc)
        </span>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {feedback.text}
        </div>
      )}

      {loading && courts.length === 0 ? (
        <div className="table-scroll" aria-busy="true" aria-label="Đang tải lịch sân">
          <table className="schedule-table">
            <thead>
              <tr>
                <th className="sticky-col">Cụm sân / Sân &amp; Giá gốc</th>
                {SLOT_HOURS.map((hour) => (
                  <th key={hour}>{String(hour).padStart(2, '0')}h</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="cluster-group-row">
                <td colSpan={SLOT_HOURS.length + 1}>
                  <span className="skeleton-box skeleton-cluster-title" />
                </td>
              </tr>
              {[1, 2, 3, 4].map((rowIdx) => (
                <tr key={rowIdx}>
                  <td className="sticky-col court-cell">
                    <span className="skeleton-box skeleton-court-name" />
                    <span className="skeleton-box skeleton-court-meta" />
                  </td>
                  {SLOT_HOURS.map((hour) => (
                    <td key={hour}>
                      <span className="skeleton-box skeleton-slot" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : visibleCourts.length === 0 ? (
        <p className="muted">Chưa có sân nào trong cụm sân này.</p>
      ) : (
        <div
          className={`table-scroll ${loading ? 'is-refreshing' : ''}`}
          aria-busy={loading}
        >
          <table className="schedule-table">
            <thead>
              <tr>
                <th className="sticky-col">Cụm sân / Sân &amp; Giá gốc</th>
                {SLOT_HOURS.map((hour) => (
                  <th key={hour}>{String(hour).padStart(2, '0')}h</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groupedVisibleCourts.map((group) => (
                <Fragment key={group.clusterId}>
                  <tr className="cluster-group-row">
                    <td colSpan={SLOT_HOURS.length + 1}>
                      <div className="cluster-group-header">
                        <div className="cluster-group-main">
                          <strong>{group.clusterName}</strong>
                          <span className="cluster-count-pill">{group.items.length} sân</span>
                          {group.clusterAddress && (
                            <span className="cluster-address-text">
                              📍 {group.clusterAddress}
                            </span>
                          )}
                        </div>
                        {group.clusterDescription && (
                          <div className="cluster-desc-text">
                            {group.clusterDescription}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                  {group.items.map((court) => {
                    const isMaintenance = court.status === 'MAINTENANCE';
                    const refPrice = getCourtReferencePrice(court);
                    const minPrice = getCourtMinPrice(court);
                    const allPrices = SLOT_HOURS.map((h) => getCourtSlotPrice(court, h));
                    const maxPrice = Math.max(...allPrices);
                    const hasDynamicPricing = minPrice !== maxPrice;
                    const selectedHoursForCourt = selections[court.id] ?? [];

                    return (
                      <tr key={court.id}>
                        <td className="sticky-col court-cell">
                          <div className="court-title-row">
                            <strong>{court.name}</strong>
                            {selectedHoursForCourt.length > 0 && (
                              <span className="court-selected-count">
                                Đã chọn {selectedHoursForCourt.length}h
                              </span>
                            )}
                            {isMaintenance && (
                              <span className="status-pill status-cancelled">Bảo trì</span>
                            )}
                          </div>
                          {court.locationDetail && (
                            <div className="court-location-text">
                              {court.locationDetail}
                            </div>
                          )}
                          <div className="court-meta">
                            <span className="avg-price-tag">
                              Gốc: <strong>{refPrice.toLocaleString('vi-VN')}đ/h</strong>
                            </span>
                            {hasDynamicPricing && (
                              <span className="price-range-tag">
                                ({formatCompactVnd(minPrice)} – {formatCompactVnd(maxPrice)})
                              </span>
                            )}
                          </div>
                        </td>
                        {SLOT_HOURS.map((hour) => {
                          const isBooked = court.bookedHours.includes(hour);
                          const past = isPastSlot(selectedDate, hour);
                          const isSelected = selectedHoursForCourt.includes(hour);
                          const disabled =
                            isMaintenance || isBooked || past || user?.role === 'ADMIN';

                          const slotPrice = getCourtSlotPrice(court, hour);
                          const trend = getSlotPriceTrend(slotPrice, refPrice);

                          let cls = 'slot-btn ';
                          if (isBooked) cls += 'slot-booked';
                          else if (isMaintenance || past) cls += 'slot-disabled';
                          else if (isSelected) cls += 'slot-selected';
                          else cls += 'slot-free';

                          const trendHint =
                            trend === 'up'
                              ? 'Cao hơn giá gốc'
                              : trend === 'down'
                                ? 'Giảm so với giá gốc'
                                : 'Giá gốc tiêu chuẩn';

                          return (
                            <td key={hour}>
                              {loading ? (
                                <span className="skeleton-box skeleton-slot" />
                              ) : (
                                <button
                                  type="button"
                                  className={cls}
                                  disabled={disabled || submitting}
                                  title={`${court.clusterName} - ${court.name} (${hour}:00-${hour + 1}:00) | Giá: ${slotPrice.toLocaleString('vi-VN')}đ (${trendHint}: ${refPrice.toLocaleString('vi-VN')}đ)`}
                                  onClick={() => toggleSlot(court.id, hour)}
                                >
                                  {isBooked ? (
                                    <span className="slot-main-text">Kín</span>
                                  ) : isMaintenance ? (
                                    <span className="slot-main-text">BT</span>
                                  ) : past ? (
                                    <span className="slot-main-text">—</span>
                                  ) : (
                                    <>
                                      {trend !== 'same' && (
                                        <span
                                          className={`slot-corner-badge ${
                                            trend === 'down'
                                              ? 'slot-corner-down'
                                              : 'slot-corner-up'
                                          }`}
                                          aria-hidden="true"
                                        >
                                          {trend === 'down' ? (
                                            <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                                              <path
                                                d="M6 2.5V9.5M6 9.5L3 6.5M6 9.5L9 6.5"
                                                stroke="currentColor"
                                                strokeWidth="2.2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                              />
                                            </svg>
                                          ) : (
                                            <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                                              <path
                                                d="M6 9.5V2.5M6 2.5L3 5.5M6 2.5L9 5.5"
                                                stroke="currentColor"
                                                strokeWidth="2.2"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                              />
                                            </svg>
                                          )}
                                        </span>
                                      )}
                                      <span className="slot-main-text">
                                        {isSelected
                                          ? `✓ ${formatCompactVnd(slotPrice)}`
                                          : formatCompactVnd(slotPrice)}
                                      </span>
                                    </>
                                  )}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {user?.role !== 'ADMIN' && selectedSummary.entries.length > 0 && (
        <div className="booking-bar">
          <div className="booking-bar-details">
            <div className="booking-bar-header">
              <span>
                Đang chọn <strong>{selectedSummary.entries.length} sân</strong> ({selectedSummary.totalSlots} khung giờ) — Ngày <strong>{selectedDate}</strong>
              </span>
              <button
                type="button"
                className="btn-clear-selection"
                onClick={() => setSelections({})}
              >
                Bỏ chọn tất cả
              </button>
            </div>
            <div className="booking-selected-list">
              {selectedSummary.entries.map(({ court, slotHours, subtotal }) => (
                <div key={court.id} className="booking-selected-item">
                  <span>
                    <small className="cluster-pill-inline">{court.clusterName}</small>{' '}
                    <strong>{court.name}</strong>: {formatSlotHours(slotHours)} —{' '}
                    <strong>{subtotal.toLocaleString('vi-VN')}đ</strong>
                  </span>
                  <button
                    type="button"
                    className="btn-remove-court"
                    title={`Bỏ chọn ${court.name}`}
                    onClick={() => removeCourtSelection(court.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="booking-bar-actions">
            <div className="booking-total-box">
              <div>
                Tổng cộng:{' '}
                <strong className="grand-total-text">
                  {selectedSummary.grandTotal.toLocaleString('vi-VN')}đ
                </strong>
              </div>
              {selectedSummary.diffAmount !== 0 && (
                <div className="booking-diff-note">
                  {selectedSummary.diffAmount < 0 ? (
                    <span className="slot-delta slot-delta-down">
                      Tiết kiệm {Math.abs(selectedSummary.diffAmount).toLocaleString('vi-VN')}đ so với giá gốc
                    </span>
                  ) : (
                    <span className="slot-delta slot-delta-up">
                      Phụ thu giờ cao điểm +{selectedSummary.diffAmount.toLocaleString('vi-VN')}đ so với giá gốc
                    </span>
                  )}
                </div>
              )}
            </div>

            {user ? (
              <button
                type="button"
                className="btn-primary"
                disabled={submitting}
                onClick={() => void handleBook()}
              >
                {submitting
                  ? 'Đang đặt...'
                  : `Đặt ${selectedSummary.entries.length} sân (${selectedSummary.totalSlots}h)`}
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={onRequireLogin}>
                Đăng nhập để đặt
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
