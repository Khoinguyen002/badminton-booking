import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookingAction,
  BookingListItemDto,
  BookingStatus,
  buildTierSlotPrices,
  CourtClusterDto,
  CourtDto,
  CourtStatus,
  createCluster,
  createCourt,
  extractTierPrices,
  fetchBookings,
  fetchClusters,
  fetchCourts,
  formatCompactVnd,
  formatSlotHours,
  getCourtReferencePrice,
  getCourtSlotPrice,
  getSlotPriceTrend,
  SLOT_HOURS,
  SlotPricesMap,
  updateBookingStatus,
  updateCluster,
  updateCourt,
} from '../api/client';
import { DatePicker } from './DatePicker';

const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

function computeMinFromMap(slotPrices: SlotPricesMap): number {
  const vals = SLOT_HOURS.map((h) => Number(slotPrices[h]) || 0).filter((v) => v > 0);
  return vals.length > 0 ? Math.min(...vals) : 0;
}

function resolveRefPrice(basePriceInput: string, slotPrices: SlotPricesMap): number {
  const parsed = Number(basePriceInput);
  if (Number.isInteger(parsed) && parsed > 0) return parsed;
  return computeMinFromMap(slotPrices);
}

export function AdminSection() {
  const [clusters, setClusters] = useState<CourtClusterDto[]>([]);
  const [courts, setCourts] = useState<CourtDto[]>([]);
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterClusterId, setFilterClusterId] = useState<number | 'ALL'>('ALL');

  // Form tạo Điểm sân / Cụm sân mới
  const [newClusterTitle, setNewClusterTitle] = useState('');
  const [newClusterAddress, setNewClusterAddress] = useState('');
  const [newClusterDesc, setNewClusterDesc] = useState('');
  const [editingCluster, setEditingCluster] = useState<CourtClusterDto | null>(null);

  // Form tạo Sân con mới
  const [newClusterId, setNewClusterId] = useState<number>(1);
  const [newName, setNewName] = useState('');
  const [newLocationDetail, setNewLocationDetail] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('');
  const [newMorningPrice, setNewMorningPrice] = useState('60000');
  const [newDayPrice, setNewDayPrice] = useState('80000');
  const [newEveningPrice, setNewEveningPrice] = useState('110000');
  const [newCustomHourly, setNewCustomHourly] = useState(false);
  const [newSlotPrices, setNewSlotPrices] = useState<SlotPricesMap>(() =>
    buildTierSlotPrices(60000, 80000, 110000),
  );

  // State chỉnh sửa Sân con
  const [editingCourt, setEditingCourt] = useState<{
    id: number;
    clusterId: number;
    name: string;
    locationDetail: string;
    basePrice: string;
    status: CourtStatus;
    morningPrice: string;
    dayPrice: string;
    eveningPrice: string;
    slotPrices: SlotPricesMap;
    showHourlyGrid: boolean;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadData = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const [clusterList, courtList, bookingList] = await Promise.all([
        fetchClusters(),
        fetchCourts(),
        fetchBookings(date || undefined),
      ]);
      setClusters(clusterList);
      setCourts(courtList);
      setBookings(bookingList);
      if (clusterList.length > 0) {
        setNewClusterId((prev) =>
          clusterList.some((c) => c.id === prev) ? prev : clusterList[0].id,
        );
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu quản lý.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(filterDate);
  }, [filterDate, loadData]);

  const visibleCourts = useMemo(() => {
    if (filterClusterId === 'ALL') return courts;
    return courts.filter((c) => c.clusterId === filterClusterId);
  }, [courts, filterClusterId]);

  const handleAddCluster = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create-cluster');
    setFeedback(null);
    try {
      const created = await createCluster({
        name: newClusterTitle,
        address: newClusterAddress,
        description: newClusterDesc,
      });
      setNewClusterTitle('');
      setNewClusterAddress('');
      setNewClusterDesc('');
      setNewClusterId(created.id);
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã thêm điểm sân "${created.name}" (${created.address}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Thêm điểm sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveCluster = async () => {
    if (!editingCluster) return;
    setBusyKey(`cluster-${editingCluster.id}`);
    setFeedback(null);
    try {
      await updateCluster(editingCluster.id, {
        name: editingCluster.name,
        address: editingCluster.address,
        description: editingCluster.description,
      });
      setEditingCluster(null);
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã cập nhật thông tin điểm sân "${editingCluster.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật điểm sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleNewTierChange = (
    tier: 'morning' | 'day' | 'evening',
    value: string,
  ) => {
    const nextMorning = tier === 'morning' ? value : newMorningPrice;
    const nextDay = tier === 'day' ? value : newDayPrice;
    const nextEvening = tier === 'evening' ? value : newEveningPrice;

    if (tier === 'morning') setNewMorningPrice(value);
    if (tier === 'day') setNewDayPrice(value);
    if (tier === 'evening') setNewEveningPrice(value);

    setNewSlotPrices(
      buildTierSlotPrices(
        Number(nextMorning) || 0,
        Number(nextDay) || 0,
        Number(nextEvening) || 0,
      ),
    );
  };

  const newRefPreview = useMemo(
    () => resolveRefPrice(newBasePrice, newSlotPrices),
    [newBasePrice, newSlotPrices],
  );

  const handleAddCourt = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create-court');
    setFeedback(null);
    try {
      await createCourt({
        clusterId: newClusterId,
        name: newName,
        locationDetail: newLocationDetail,
        pricePerHour: newRefPreview,
        slotPrices: newSlotPrices,
        status: 'ACTIVE',
      });
      setNewName('');
      setNewLocationDetail('');
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã thêm sân "${newName}" (Mốc giá gốc: ${newRefPreview.toLocaleString('vi-VN')}đ/h).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Thêm sân mới thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const startEditCourt = (court: CourtDto) => {
    const tiers = extractTierPrices(court.slotPrices, court.pricePerHour);
    const map: SlotPricesMap = {};
    for (const h of SLOT_HOURS) {
      map[h] = getCourtSlotPrice(court, h);
    }
    setEditingCourt({
      id: court.id,
      clusterId: court.clusterId,
      name: court.name,
      locationDetail: court.locationDetail,
      basePrice: String(court.pricePerHour),
      status: court.status,
      morningPrice: String(tiers.morning),
      dayPrice: String(tiers.day),
      eveningPrice: String(tiers.evening),
      slotPrices: map,
      showHourlyGrid: false,
    });
  };

  const handleEditTierChange = (
    tier: 'morning' | 'day' | 'evening',
    value: string,
  ) => {
    if (!editingCourt) return;
    const nextMorning = tier === 'morning' ? value : editingCourt.morningPrice;
    const nextDay = tier === 'day' ? value : editingCourt.dayPrice;
    const nextEvening = tier === 'evening' ? value : editingCourt.eveningPrice;

    setEditingCourt({
      ...editingCourt,
      morningPrice: nextMorning,
      dayPrice: nextDay,
      eveningPrice: nextEvening,
      slotPrices: buildTierSlotPrices(
        Number(nextMorning) || 0,
        Number(nextDay) || 0,
        Number(nextEvening) || 0,
      ),
    });
  };

  const handleSaveEditingCourt = async () => {
    if (!editingCourt) return;
    setBusyKey(`court-${editingCourt.id}`);
    setFeedback(null);
    try {
      const refPrice = resolveRefPrice(
        editingCourt.basePrice,
        editingCourt.slotPrices,
      );
      await updateCourt(editingCourt.id, {
        clusterId: editingCourt.clusterId,
        name: editingCourt.name,
        locationDetail: editingCourt.locationDetail,
        pricePerHour: refPrice,
        slotPrices: editingCourt.slotPrices,
        status: editingCourt.status,
      });
      setEditingCourt(null);
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã cập nhật sân "${editingCourt.name}" (Mốc giá gốc: ${refPrice.toLocaleString('vi-VN')}đ/h).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật thông tin sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleCourtStatus = async (court: CourtDto) => {
    setBusyKey(`court-${court.id}`);
    setFeedback(null);
    try {
      const nextStatus: CourtStatus =
        court.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE';
      const map: SlotPricesMap = {};
      for (const h of SLOT_HOURS) {
        map[h] = getCourtSlotPrice(court, h);
      }
      await updateCourt(court.id, {
        clusterId: court.clusterId,
        name: court.name,
        locationDetail: court.locationDetail,
        pricePerHour: court.pricePerHour,
        slotPrices: map,
        status: nextStatus,
      });
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã chuyển trạng thái "${court.name}" sang ${nextStatus === 'ACTIVE' ? 'Đang hoạt động' : 'Đang bảo trì'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật trạng thái sân thất bại.',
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
        text: err instanceof Error ? err.message : 'Cập nhật trạng thái đơn đặt sân thất bại.',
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

      {/* MỤC 1: QUẢN LÝ BẢNG ĐIỂM SÂN / CỤM SÂN */}
      <div>
        <h2 className="section-title">1. Quản lý Điểm sân / Cụm sân (Bảng court_clusters)</h2>
        <p className="muted">
          Mỗi điểm sân (cụm sân) lưu tên cơ sở, địa chỉ vị trí cụ thể và thông tin tiện ích, bên trong gồm nhiều sân cầu lông con.
        </p>

        <form onSubmit={handleAddCluster} className="pricing-card">
          <div className="pricing-card-header">
            <strong>Thêm Điểm sân / Cụm sân mới</strong>
          </div>
          <div className="pricing-grid-row">
            <label className="field">
              <span>Tên điểm sân / cụm sân</span>
              <input
                type="text"
                required
                placeholder="Ví dụ: Cụm Sân Bình Thạnh"
                value={newClusterTitle}
                onChange={(e) => setNewClusterTitle(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Địa chỉ vị trí điểm sân</span>
              <input
                type="text"
                required
                placeholder="Ví dụ: 120 Điện Biên Phủ, Quận Bình Thạnh, TP.HCM"
                value={newClusterAddress}
                onChange={(e) => setNewClusterAddress(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Mô tả tiện ích / ghi chú vị trí</span>
              <input
                type="text"
                placeholder="Ví dụ: 6 sân thảm BWF, có bãi xe hơi miễn phí"
                value={newClusterDesc}
                onChange={(e) => setNewClusterDesc(e.target.value)}
              />
            </label>
          </div>
          <div className="pricing-card-actions">
            <span className="muted">Điểm sân mới sẽ xuất hiện ngay trong danh sách chọn khi thêm sân con.</span>
            <button
              type="submit"
              className="btn-primary"
              disabled={busyKey === 'create-cluster'}
            >
              {busyKey === 'create-cluster' ? 'Đang thêm...' : 'Thêm điểm sân'}
            </button>
          </div>
        </form>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã cụm</th>
                <th>Tên điểm sân / cụm sân</th>
                <th>Địa chỉ vị trí</th>
                <th>Thông tin mô tả</th>
                <th>Số sân con</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {clusters.map((cluster) => {
                const isEditing = editingCluster?.id === cluster.id;
                const isBusy = busyKey === `cluster-${cluster.id}`;
                const courtCount = courts.filter((c) => c.clusterId === cluster.id).length;

                return (
                  <tr key={cluster.id}>
                    <td><strong>#{cluster.id}</strong></td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingCluster.name}
                          onChange={(e) =>
                            setEditingCluster({ ...editingCluster, name: e.target.value })
                          }
                        />
                      ) : (
                        <strong>{cluster.name}</strong>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingCluster.address}
                          onChange={(e) =>
                            setEditingCluster({ ...editingCluster, address: e.target.value })
                          }
                        />
                      ) : (
                        <span>📍 {cluster.address}</span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingCluster.description}
                          onChange={(e) =>
                            setEditingCluster({
                              ...editingCluster,
                              description: e.target.value,
                            })
                          }
                        />
                      ) : (
                        <span className="muted">{cluster.description || '—'}</span>
                      )}
                    </td>
                    <td>
                      <span className="cluster-badge">{courtCount} sân</span>
                    </td>
                    <td className="action-group">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleSaveCluster()}
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => setEditingCluster(null)}
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setEditingCluster(cluster)}
                        >
                          Sửa thông tin điểm sân
                        </button>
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

      {/* MỤC 2: QUẢN LÝ SÂN CON & GIÁ THEO KHUNG GIỜ */}
      <div>
        <h2 className="section-title">2. Quản lý Sân con, Vị trí trong cụm &amp; Giá theo khung giờ (Bảng courts)</h2>
        <p className="muted">
          Nếu để trống <strong>Giá gốc (Base)</strong>, hệ thống tự động lấy <strong>giá thấp nhất trong ngày</strong> làm mốc: bằng giá gốc không hiện badge, cao hơn hiện chấm đỏ góc trên phải; nếu Admin đặt Giá gốc riêng thì khung giờ rẻ hơn sẽ hiện chấm xanh góc trên phải.
        </p>

        <form onSubmit={handleAddCourt} className="pricing-card">
          <div className="pricing-card-header">
            <strong>Thêm Sân mới vào Điểm sân</strong>
            <span className="avg-preview-badge">
              Mốc giá gốc so sánh: <strong>{newRefPreview.toLocaleString('vi-VN')}đ/giờ</strong>
              {!newBasePrice && ' (Tự lấy giá thấp nhất trong ngày)'}
            </span>
          </div>

          <div className="pricing-grid-row">
            <label className="field">
              <span>Thuộc Điểm sân / Cụm sân</span>
              <select
                value={newClusterId}
                onChange={(e) => setNewClusterId(Number(e.target.value))}
              >
                {clusters.map((cluster) => (
                  <option key={cluster.id} value={cluster.id}>
                    {cluster.name} — {cluster.address}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Tên sân con</span>
              <input
                type="text"
                required
                placeholder="Ví dụ: Sân số 3"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Vị trí cụ thể trong điểm sân</span>
              <input
                type="text"
                placeholder="Ví dụ: Khu A - Dãy ngoài gần cửa chính"
                value={newLocationDetail}
                onChange={(e) => setNewLocationDetail(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Giá gốc / Base (trống = lấy giá thấp nhất)</span>
              <input
                type="number"
                min={0}
                step={1000}
                placeholder="Để trống = lấy giá thấp nhất"
                value={newBasePrice}
                onChange={(e) => setNewBasePrice(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Sáng thấp điểm (06h–10h)</span>
              <input
                type="number"
                required
                min={1000}
                step={1000}
                value={newMorningPrice}
                onChange={(e) => handleNewTierChange('morning', e.target.value)}
              />
            </label>

            <label className="field">
              <span>Ngày tiêu chuẩn (10h–17h)</span>
              <input
                type="number"
                required
                min={1000}
                step={1000}
                value={newDayPrice}
                onChange={(e) => handleNewTierChange('day', e.target.value)}
              />
            </label>

            <label className="field">
              <span>Tối cao điểm (17h–22h)</span>
              <input
                type="number"
                required
                min={1000}
                step={1000}
                value={newEveningPrice}
                onChange={(e) => handleNewTierChange('evening', e.target.value)}
              />
            </label>
          </div>

          <div className="pricing-card-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setNewCustomHourly((v) => !v)}
            >
              {newCustomHourly
                ? 'Ẩn chỉnh chi tiết 16 khung giờ'
                : 'Chỉnh riêng từng khung giờ (06h – 21h)'}
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={busyKey === 'create-court'}
            >
              {busyKey === 'create-court' ? 'Đang thêm...' : 'Thêm sân mới'}
            </button>
          </div>

          {newCustomHourly && (
            <div className="hourly-editor-grid">
              {SLOT_HOURS.map((hour) => {
                const price = newSlotPrices[hour] ?? 0;
                const trend = getSlotPriceTrend(price, newRefPreview);
                return (
                  <label key={hour} className="hourly-cell">
                    <span className="hourly-cell-top">
                      <strong>{String(hour).padStart(2, '0')}h</strong>
                      {trend !== 'same' && (
                        <span
                          className={`slot-corner-badge legend-corner-badge ${
                            trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                          }`}
                          aria-hidden="true"
                        >
                          {trend === 'down' ? (
                            <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                              <path d="M6 2.5V9.5M6 9.5L3 6.5M6 9.5L9 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          ) : (
                            <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                              <path d="M6 9.5V2.5M6 2.5L3 5.5M6 2.5L9 5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                      )}
                    </span>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={price}
                      onChange={(e) =>
                        setNewSlotPrices((prev) => ({
                          ...prev,
                          [hour]: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </label>
                );
              })}
            </div>
          )}
        </form>

        {clusters.length > 0 && (
          <div className="cluster-tabs">
            <button
              type="button"
              className={filterClusterId === 'ALL' ? 'active' : ''}
              onClick={() => setFilterClusterId('ALL')}
            >
              Tất cả điểm sân ({courts.length})
            </button>
            {clusters.map((cluster) => (
              <button
                key={cluster.id}
                type="button"
                className={filterClusterId === cluster.id ? 'active' : ''}
                onClick={() => setFilterClusterId(cluster.id)}
              >
                {cluster.name} ({courts.filter((c) => c.clusterId === cluster.id).length})
              </button>
            ))}
          </div>
        )}

        {editingCourt && (
          <div className="pricing-card editing-highlight">
            <div className="pricing-card-header">
              <strong>
                Đang chỉnh sửa sân #{editingCourt.id}: {editingCourt.name}
              </strong>
              <span className="avg-preview-badge">
                Mốc giá gốc so sánh:{' '}
                <strong>
                  {resolveRefPrice(editingCourt.basePrice, editingCourt.slotPrices).toLocaleString('vi-VN')}đ/giờ
                </strong>
              </span>
            </div>

            <div className="pricing-grid-row">
              <label className="field">
                <span>Thuộc Điểm sân / Cụm sân</span>
                <select
                  value={editingCourt.clusterId}
                  onChange={(e) =>
                    setEditingCourt({
                      ...editingCourt,
                      clusterId: Number(e.target.value),
                    })
                  }
                >
                  {clusters.map((cluster) => (
                    <option key={cluster.id} value={cluster.id}>
                      {cluster.name} — {cluster.address}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Tên sân</span>
                <input
                  type="text"
                  value={editingCourt.name}
                  onChange={(e) =>
                    setEditingCourt({ ...editingCourt, name: e.target.value })
                  }
                />
              </label>

              <label className="field">
                <span>Vị trí cụ thể trong điểm sân</span>
                <input
                  type="text"
                  placeholder="Ví dụ: Khu A - Gần cổng chính"
                  value={editingCourt.locationDetail}
                  onChange={(e) =>
                    setEditingCourt({
                      ...editingCourt,
                      locationDetail: e.target.value,
                    })
                  }
                />
              </label>

              <label className="field">
                <span>Giá gốc / Base (trống = lấy giá thấp nhất)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  placeholder="Để trống = lấy giá thấp nhất"
                  value={editingCourt.basePrice}
                  onChange={(e) =>
                    setEditingCourt({ ...editingCourt, basePrice: e.target.value })
                  }
                />
              </label>

              <label className="field">
                <span>Sáng (06h–10h)</span>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={editingCourt.morningPrice}
                  onChange={(e) => handleEditTierChange('morning', e.target.value)}
                />
              </label>

              <label className="field">
                <span>Ngày (10h–17h)</span>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={editingCourt.dayPrice}
                  onChange={(e) => handleEditTierChange('day', e.target.value)}
                />
              </label>

              <label className="field">
                <span>Tối cao điểm (17h–22h)</span>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={editingCourt.eveningPrice}
                  onChange={(e) => handleEditTierChange('evening', e.target.value)}
                />
              </label>
            </div>

            <div className="pricing-card-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  setEditingCourt({
                    ...editingCourt,
                    showHourlyGrid: !editingCourt.showHourlyGrid,
                  })
                }
              >
                {editingCourt.showHourlyGrid
                  ? 'Ẩn bảng giá 16 khung giờ'
                  : 'Chỉnh riêng từng khung giờ (06h – 21h)'}
              </button>
              <div className="action-group">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busyKey === `court-${editingCourt.id}`}
                  onClick={() => void handleSaveEditingCourt()}
                >
                  Lưu cấu hình sân
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditingCourt(null)}
                >
                  Đóng
                </button>
              </div>
            </div>

            {editingCourt.showHourlyGrid && (
              <div className="hourly-editor-grid">
                {SLOT_HOURS.map((hour) => {
                  const price = editingCourt.slotPrices[hour] ?? 0;
                  const ref = resolveRefPrice(editingCourt.basePrice, editingCourt.slotPrices);
                  const trend = getSlotPriceTrend(price, ref);
                  return (
                    <label key={hour} className="hourly-cell">
                      <span className="hourly-cell-top">
                        <strong>{String(hour).padStart(2, '0')}h</strong>
                        {trend !== 'same' && (
                          <span
                            className={`slot-corner-badge legend-corner-badge ${
                              trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                            }`}
                            aria-hidden="true"
                          >
                            {trend === 'down' ? (
                              <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                                <path d="M6 2.5V9.5M6 9.5L3 6.5M6 9.5L9 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            ) : (
                              <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                                <path d="M6 9.5V2.5M6 2.5L3 5.5M6 2.5L9 5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </span>
                        )}
                      </span>
                      <input
                        type="number"
                        min={1000}
                        step={1000}
                        value={price}
                        onChange={(e) =>
                          setEditingCourt({
                            ...editingCourt,
                            slotPrices: {
                              ...editingCourt.slotPrices,
                              [hour]: Number(e.target.value) || 0,
                            },
                          })
                        }
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã sân</th>
                <th>Điểm sân / Cụm sân</th>
                <th>Tên sân &amp; Vị trí cụ thể</th>
                <th>Mốc giá gốc</th>
                <th>Bảng giá theo dải khung giờ</th>
                <th>Trạng thái</th>
                <th>Thao tác quản lý</th>
              </tr>
            </thead>
            <tbody>
              {visibleCourts.map((c) => {
                const isBusy = busyKey === `court-${c.id}`;
                const refPrice = getCourtReferencePrice(c);
                const tiers = extractTierPrices(c.slotPrices, c.pricePerHour);
                const morningTrend = getSlotPriceTrend(tiers.morning, refPrice);
                const dayTrend = getSlotPriceTrend(tiers.day, refPrice);
                const eveningTrend = getSlotPriceTrend(tiers.evening, refPrice);

                return (
                  <tr key={c.id}>
                    <td><strong>#{c.id}</strong></td>
                    <td>
                      <span className="cluster-badge">{c.clusterName}</span>
                      <div className="court-meta">📍 {c.clusterAddress}</div>
                    </td>
                    <td>
                      <strong>{c.name}</strong>
                      {c.locationDetail && (
                        <div className="court-meta">{c.locationDetail}</div>
                      )}
                    </td>
                    <td>
                      <strong>{refPrice.toLocaleString('vi-VN')}đ/h</strong>
                    </td>
                    <td>
                      <div className="tier-summary-chips">
                        <span>
                          Sáng 6–10h: <strong>{formatCompactVnd(tiers.morning)}</strong>
                          {morningTrend !== 'same' && (
                            <span
                              className={`slot-corner-badge legend-corner-badge ${
                                morningTrend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                              }`}
                            >
                              {morningTrend === 'down' ? '↓' : '↑'}
                            </span>
                          )}
                        </span>
                        <span>
                          Ngày 10–17h: <strong>{formatCompactVnd(tiers.day)}</strong>
                          {dayTrend !== 'same' && (
                            <span
                              className={`slot-corner-badge legend-corner-badge ${
                                dayTrend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                              }`}
                            >
                              {dayTrend === 'down' ? '↓' : '↑'}
                            </span>
                          )}
                        </span>
                        <span>
                          Tối 17–22h: <strong>{formatCompactVnd(tiers.evening)}</strong>
                          {eveningTrend !== 'same' && (
                            <span
                              className={`slot-corner-badge legend-corner-badge ${
                                eveningTrend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                              }`}
                            >
                              {eveningTrend === 'down' ? '↓' : '↑'}
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${c.status === 'ACTIVE' ? 'status-confirmed' : 'status-cancelled'}`}
                      >
                        {c.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đang bảo trì'}
                      </span>
                    </td>
                    <td className="action-group">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={isBusy || loading}
                        onClick={() => startEditCourt(c)}
                      >
                        Chỉnh sửa sân &amp; giá
                      </button>
                      <button
                        type="button"
                        className={c.status === 'ACTIVE' ? 'btn-danger' : 'btn-primary'}
                        disabled={isBusy || loading}
                        onClick={() => void handleToggleCourtStatus(c)}
                      >
                        {c.status === 'ACTIVE' ? 'Chuyển sang bảo trì' : 'Mở hoạt động lại'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <hr className="divider" />

      {/* MỤC 3: QUẢN LÝ & DUYỆT ĐƠN ĐẶT SÂN */}
      <div>
        <div className="toolbar">
          <h2 className="section-title">3. Quản lý &amp; Duyệt đơn đặt sân</h2>
          <div className="toolbar-controls">
            <div className="inline-label">
              <span>Lọc theo ngày đặt:</span>
              <DatePicker
                value={filterDate}
                onChange={setFilterDate}
                placeholder="Tất cả các ngày"
                allowClear
              />
            </div>
            {filterDate && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setFilterDate('')}
              >
                Xem tất cả các ngày
              </button>
            )}
          </div>
        </div>

        {bookings.length === 0 ? (
          <p className="muted">Không có đơn đặt sân nào khớp với bộ lọc hiện tại.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Thông tin khách hàng</th>
                  <th>Điểm sân &amp; Vị trí sân</th>
                  <th>Ngày đặt</th>
                  <th>Khung giờ</th>
                  <th>Tổng thanh toán</th>
                  <th>Trạng thái</th>
                  <th>Thao tác xử lý</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => {
                  const isBusy = busyKey === `booking-${b.id}`;
                  return (
                    <tr key={b.id}>
                      <td><strong>#{b.id}</strong></td>
                      <td>
                        <strong>{b.customerName}</strong>
                        <div className="court-meta">{b.customerEmail}</div>
                      </td>
                      <td>
                        <div>
                          <span className="cluster-badge">{b.clusterName}</span>{' '}
                          <strong>{b.courtName}</strong>
                        </div>
                        <div className="court-meta">
                          {b.locationDetail ? `${b.locationDetail} • ` : ''}
                          {b.clusterAddress}
                        </div>
                      </td>
                      <td>{b.bookingDate}</td>
                      <td>{formatSlotHours(b.slotHours)}</td>
                      <td><strong>{b.totalPrice.toLocaleString('vi-VN')} VNĐ</strong></td>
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
                            Xác nhận đơn
                          </button>
                        )}
                        {b.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleBookingAction(b.id, 'COMPLETE')}
                          >
                            Đánh dấu hoàn thành
                          </button>
                        )}
                        {(b.status === 'PENDING' || b.status === 'CONFIRMED') ? (
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={isBusy}
                            onClick={() => void handleBookingAction(b.id, 'CANCEL')}
                          >
                            Hủy đơn
                          </button>
                        ) : (
                          <span className="muted">Đã đóng</span>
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
