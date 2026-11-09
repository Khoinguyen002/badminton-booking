import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookingAction,
  BookingListItemDto,
  BookingStatus,
  CourtClusterDto,
  CourtDto,
  CourtStatus,
  createCluster,
  createCourt,
  deleteCluster,
  fetchBookings,
  fetchClusters,
  fetchCourts,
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
import {
  BookingIcon,
  ChevronRightIcon,
  CloseIcon,
  ClusterIcon,
  CourtIcon,
  EditIcon,
  InfoIcon,
  MapPinIcon,
  PlusIcon,
  TrashIcon,
  TrendDownIcon,
  TrendUpIcon,
  ZapIcon,
} from './icons';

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

function createDefaultSlotPrices(initialPrice = 70000): SlotPricesMap {
  const map: SlotPricesMap = {};
  for (const h of SLOT_HOURS) {
    map[h] = initialPrice;
  }
  return map;
}

export type AdminTabKey = 'courts' | 'clusters' | 'bookings';

export function AdminSection() {
  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabKey>('courts');

  const [clusters, setClusters] = useState<CourtClusterDto[]>([]);
  const [courts, setCourts] = useState<CourtDto[]>([]);
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterClusterId, setFilterClusterId] = useState<number | 'ALL'>('ALL');
  const [filterBookingStatus, setFilterBookingStatus] = useState<BookingStatus | 'ALL'>('ALL');

  // Form tạo Điểm sân mới
  const [newClusterTitle, setNewClusterTitle] = useState('');
  const [newClusterAddress, setNewClusterAddress] = useState('');
  const [newClusterDesc, setNewClusterDesc] = useState('');
  const [editingCluster, setEditingCluster] = useState<CourtClusterDto | null>(null);

  // Modal states cho Điểm sân (Detail / Add / Edit)
  const [viewingCluster, setViewingCluster] = useState<CourtClusterDto | null>(null);
  const [isAddingClusterModal, setIsAddingClusterModal] = useState(false);
  const [editingClusterModal, setEditingClusterModal] = useState<CourtClusterDto | null>(null);

  // Form tạo Sân con mới (Auto-show 16 khung giờ)
  const [newClusterId, setNewClusterId] = useState<number>(1);
  const [newName, setNewName] = useState('');
  const [newLocationDetail, setNewLocationDetail] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('70000');
  const [newSlotPrices, setNewSlotPrices] = useState<SlotPricesMap>(() =>
    createDefaultSlotPrices(70000),
  );

  // State chỉnh sửa Sân con (Auto-show 16 khung giờ)
  const [editingCourt, setEditingCourt] = useState<{
    id: number;
    clusterId: number;
    name: string;
    locationDetail: string;
    basePrice: string;
    status: CourtStatus;
    slotPrices: SlotPricesMap;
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

  const visibleBookings = useMemo(() => {
    if (filterBookingStatus === 'ALL') return bookings;
    return bookings.filter((b) => b.status === filterBookingStatus);
  }, [bookings, filterBookingStatus]);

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

  const handleDeleteCluster = async (cluster: CourtClusterDto) => {
    const courtCount = courts.filter((c) => c.clusterId === cluster.id).length;
    if (courtCount > 0) {
      alert(
        `Không thể xóa điểm sân "${cluster.name}" vì vẫn còn ${courtCount} sân con trực thuộc. Vui lòng chuyển hoặc xóa các sân con trước khi xóa điểm sân.`,
      );
      return;
    }

    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn xóa điểm sân "${cluster.name}" (#${cluster.id}) không? Thao tác này không thể hoàn tác.`,
    );
    if (!confirmed) return;

    setBusyKey(`delete-cluster-${cluster.id}`);
    setFeedback(null);
    try {
      await deleteCluster(cluster.id);
      if (filterClusterId === cluster.id) {
        setFilterClusterId('ALL');
      }
      if (viewingCluster?.id === cluster.id) {
        setViewingCluster(null);
      }
      if (editingClusterModal?.id === cluster.id) {
        setEditingClusterModal(null);
      }
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã xóa điểm sân "${cluster.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Xóa điểm sân thất bại.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateClusterFromModal = async (e: FormEvent) => {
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
      setIsAddingClusterModal(false);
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

  const handleUpdateClusterFromModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingClusterModal) return;
    setBusyKey(`cluster-${editingClusterModal.id}`);
    setFeedback(null);
    try {
      await updateCluster(editingClusterModal.id, {
        name: editingClusterModal.name,
        address: editingClusterModal.address,
        description: editingClusterModal.description,
      });
      const updated = { ...editingClusterModal };
      setEditingClusterModal(null);
      if (viewingCluster?.id === updated.id) {
        setViewingCluster(updated);
      }
      await loadData(filterDate);
      setFeedback({
        type: 'success',
        text: `Đã cập nhật thông tin điểm sân "${updated.name}".`,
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

  const newRefPreview = useMemo(
    () => resolveRefPrice(newBasePrice, newSlotPrices),
    [newBasePrice, newSlotPrices],
  );

  const handleApplyBaseToAllNewSlots = () => {
    const price = Number(newBasePrice);
    if (!price || price <= 0) return;
    const next: SlotPricesMap = {};
    for (const h of SLOT_HOURS) {
      next[h] = price;
    }
    setNewSlotPrices(next);
  };

  const handleApplyBaseToAllEditSlots = () => {
    if (!editingCourt) return;
    const price = Number(editingCourt.basePrice);
    if (!price || price <= 0) return;
    const next: SlotPricesMap = {};
    for (const h of SLOT_HOURS) {
      next[h] = price;
    }
    setEditingCourt({
      ...editingCourt,
      slotPrices: next,
    });
  };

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
      slotPrices: map,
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
      const actionText =
        action === 'CONFIRM' ? 'xác nhận' : action === 'COMPLETE' ? 'hoàn thành' : 'hủy';
      setFeedback({
        type: 'success',
        text: `Đã ${actionText} đơn đặt sân #${bookingId}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cập nhật đơn đặt sân thất bại.',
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

      {/* THANH CHUYỂN TAB ĐIỀU KHIỂN: SÂN CON / ĐIỂM SÂN / ĐƠN ĐẶT */}
      <div className="admin-main-tabs" role="tablist" aria-label="Thanh quản trị">
        <button
          type="button"
          role="tab"
          aria-selected={activeAdminTab === 'courts'}
          className={`admin-main-tab-btn ${activeAdminTab === 'courts' ? 'active' : ''}`}
          onClick={() => setActiveAdminTab('courts')}
        >
          <span className="tab-icon">
            <CourtIcon size={18} />
          </span>
          <span>Quản lý Sân</span>
          <span className="tab-count-badge">{courts.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeAdminTab === 'clusters'}
          className={`admin-main-tab-btn ${activeAdminTab === 'clusters' ? 'active' : ''}`}
          onClick={() => setActiveAdminTab('clusters')}
        >
          <span className="tab-icon">
            <ClusterIcon size={18} />
          </span>
          <span>Quản lý Điểm sân</span>
          <span className="tab-count-badge">{clusters.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeAdminTab === 'bookings'}
          className={`admin-main-tab-btn ${activeAdminTab === 'bookings' ? 'active' : ''}`}
          onClick={() => setActiveAdminTab('bookings')}
        >
          <span className="tab-icon">
            <BookingIcon size={18} />
          </span>
          <span>Duyệt đơn đặt sân</span>
          <span className="tab-count-badge">{bookings.length}</span>
        </button>
      </div>

      {/* ===================== TAB 1: QUẢN LÝ SÂN CON & GIÁ KHUNG GIỜ ===================== */}
      {activeAdminTab === 'courts' && (
        <div className="admin-tab-pane">
          {/* ===================== PHẦN QUẢN LÝ ĐIỂM SÂN (CƠ SỞ HOẠT ĐỘNG) ===================== */}
          <div className="venue-mgmt-section">
            <div className="venue-mgmt-header">
              <div>
                <div className="venue-mgmt-header-title">
                  <ClusterIcon size={20} />
                  <h3>Quản lý Điểm sân ({clusters.length})</h3>
                </div>
                <p className="venue-mgmt-desc">
                  Thêm, xóa, sửa các cơ sở hoạt động và mở chi tiết danh sách sân con trực thuộc dưới dạng modal.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary btn-icon-label"
                onClick={() => {
                  setNewClusterTitle('');
                  setNewClusterAddress('');
                  setNewClusterDesc('');
                  setIsAddingClusterModal(true);
                }}
              >
                <PlusIcon size={16} />
                <span>Thêm điểm sân</span>
              </button>
            </div>

            <div className="venue-cards-grid">
              {clusters.map((cluster) => {
                const count = courts.filter((c) => c.clusterId === cluster.id).length;
                const isSelectedFilter = filterClusterId === cluster.id;
                return (
                  <div
                    key={cluster.id}
                    className={`venue-card ${isSelectedFilter ? 'is-active-filter' : ''}`}
                  >
                    <div className="venue-card-header">
                      <div className="venue-card-title-group">
                        <strong className="venue-card-name">{cluster.name}</strong>
                        <span className="cluster-badge">{count} sân con</span>
                      </div>
                    </div>

                    <div className="venue-card-body">
                      <div className="venue-card-address">
                        <MapPinIcon size={14} className="meta-pin-icon" />
                        <span>{cluster.address}</span>
                      </div>
                      {cluster.description && (
                        <div className="venue-card-desc">
                          {cluster.description}
                        </div>
                      )}
                    </div>

                    <div className="venue-card-actions">
                      <button
                        type="button"
                        className="btn-card-action btn-action-primary"
                        onClick={() => setViewingCluster(cluster)}
                        title="Mở chi tiết điểm sân dưới dạng modal"
                      >
                        <InfoIcon size={13} />
                        <span>Chi tiết</span>
                      </button>
                      <button
                        type="button"
                        className="btn-card-action"
                        onClick={() => setEditingClusterModal(cluster)}
                        title="Chỉnh sửa thông tin điểm sân"
                      >
                        <EditIcon size={13} />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        className="btn-card-action btn-action-danger"
                        disabled={busyKey === `delete-cluster-${cluster.id}`}
                        onClick={() => void handleDeleteCluster(cluster)}
                        title="Xóa điểm sân"
                      >
                        <TrashIcon size={13} />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="section-title">Quản lý Sân con &amp; Giá theo từng khung giờ</h2>
            <p className="muted">
              Quản lý danh sách sân con, vị trí cụ thể trong điểm sân và cấu hình giá chi tiết trực tiếp cho từng khung giờ (06h – 22h). Khung giờ có giá bằng giá gốc sẽ không hiện badge, cao hơn hiện chấm đỏ ↑ và thấp hơn hiện chấm xanh ↓.
            </p>

            <form onSubmit={handleAddCourt} className="pricing-card">
              <div className="pricing-card-header">
                <strong>Thêm Sân mới vào Điểm sân</strong>
                <span className="avg-preview-badge">
                  Mốc giá gốc tham chiếu: <strong>{newRefPreview.toLocaleString('vi-VN')}đ/giờ</strong>
                  {!newBasePrice && ' (Tự lấy giá thấp nhất)'}
                </span>
              </div>

              <div className="pricing-grid-row">
                <label className="field">
                  <span>Thuộc Điểm sân</span>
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
                  <span>Giá gốc tham chiếu (Base)</span>
                  <div className="base-price-input-row">
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      placeholder="Để trống = tự lấy giá thấp nhất"
                      value={newBasePrice}
                      onChange={(e) => setNewBasePrice(e.target.value)}
                    />
                    {Number(newBasePrice) > 0 && (
                      <button
                        type="button"
                        className="btn-quick-fill"
                        onClick={handleApplyBaseToAllNewSlots}
                        title="Đặt tất cả 16 khung giờ theo giá gốc này"
                      >
                        Áp dụng cho 16 giờ
                      </button>
                    )}
                  </div>
                </label>
              </div>

              {/* TỰ ĐỘNG HIỂN THỊ TRỰC TIẾP 16 KHUNG GIỜ (AUTO SHOW) */}
              <div className="hourly-editor-section">
                <div className="hourly-editor-header">
                  <div>
                    <span className="hourly-editor-title">Bảng giá chi tiết 16 khung giờ trong ngày (06h – 22h)</span>
                    <span className="hourly-editor-hint">
                      (Chỉnh giá trực tiếp theo từng khung giờ; hệ thống tự so sánh với mốc giá gốc)
                    </span>
                  </div>
                  {Number(newBasePrice) > 0 && (
                    <button
                      type="button"
                      className="btn-quick-fill"
                      onClick={handleApplyBaseToAllNewSlots}
                    >
                      <ZapIcon size={14} />
                      <span>Đặt toàn bộ 16 khung giờ = {Number(newBasePrice).toLocaleString('vi-VN')}đ</span>
                    </button>
                  )}
                </div>

                <div className="hourly-editor-grid">
                  {SLOT_HOURS.map((hour) => {
                    const price = newSlotPrices[hour] ?? 0;
                    const trend = getSlotPriceTrend(price, newRefPreview);
                    return (
                      <label key={hour} className="hourly-cell">
                        <span className="hourly-cell-top">
                          <strong>{String(hour).padStart(2, '0')}h – {String(hour + 1).padStart(2, '0')}h</strong>
                          {trend !== 'same' && (
                            <span
                              className={`slot-corner-badge legend-corner-badge ${
                                trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                              }`}
                              aria-hidden="true"
                            >
                              {trend === 'down' ? <TrendDownIcon size={9} /> : <TrendUpIcon size={9} />}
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
              </div>

              <div className="pricing-card-actions">
                <span className="muted">Sân mới thêm sẽ hiển thị ngay trên bảng lịch đặt sân của khách hàng.</span>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={busyKey === 'create-court'}
                >
                  {busyKey === 'create-court' ? 'Đang thêm...' : 'Thêm sân mới'}
                </button>
              </div>
            </form>

            {/* TAB LỌC SÂN THEO ĐIỂM SÂN */}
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

            {/* FORM CHỈNH SỬA SÂN CON KHI ĐƯỢC CHỌN (AUTO SHOW 16 KHUNG GIỜ) */}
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
                    <span>Thuộc Điểm sân</span>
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
                    <span>Giá gốc tham chiếu (Base)</span>
                    <div className="base-price-input-row">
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
                      {Number(editingCourt.basePrice) > 0 && (
                        <button
                          type="button"
                          className="btn-quick-fill"
                          onClick={handleApplyBaseToAllEditSlots}
                          title="Đặt toàn bộ 16 khung giờ theo giá gốc này"
                        >
                          Áp dụng cho 16 giờ
                        </button>
                      )}
                    </div>
                  </label>
                </div>

                {/* TỰ ĐỘNG HIỂN THỊ 16 KHUNG GIỜ KHI EDIT */}
                <div className="hourly-editor-section">
                  <div className="hourly-editor-header">
                    <div>
                      <span className="hourly-editor-title">Bảng giá chi tiết 16 khung giờ (06h – 22h)</span>
                      <span className="hourly-editor-hint">
                        (Chỉnh sửa giá trực tiếp cho từng giờ của sân này)
                      </span>
                    </div>
                    {Number(editingCourt.basePrice) > 0 && (
                      <button
                        type="button"
                        className="btn-quick-fill"
                        onClick={handleApplyBaseToAllEditSlots}
                      >
                        <ZapIcon size={14} />
                        <span>Đặt toàn bộ 16 giờ = {Number(editingCourt.basePrice).toLocaleString('vi-VN')}đ</span>
                      </button>
                    )}
                  </div>

                  <div className="hourly-editor-grid">
                    {SLOT_HOURS.map((hour) => {
                      const price = editingCourt.slotPrices[hour] ?? 0;
                      const ref = resolveRefPrice(editingCourt.basePrice, editingCourt.slotPrices);
                      const trend = getSlotPriceTrend(price, ref);
                      return (
                        <label key={hour} className="hourly-cell">
                          <span className="hourly-cell-top">
                            <strong>{String(hour).padStart(2, '0')}h – {String(hour + 1).padStart(2, '0')}h</strong>
                            {trend !== 'same' && (
                              <span
                                className={`slot-corner-badge legend-corner-badge ${
                                  trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                                }`}
                                aria-hidden="true"
                              >
                                {trend === 'down' ? <TrendDownIcon size={9} /> : <TrendUpIcon size={9} />}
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
                </div>

                <div className="pricing-card-actions">
                  <span className="muted">Thay đổi giá sẽ áp dụng cho tất cả lượt đặt sân mới.</span>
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
                      Hủy bỏ
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* DANH SÁCH SÂN CON */}
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mã sân</th>
                    <th>Điểm sân</th>
                    <th>Tên sân &amp; Vị trí cụ thể</th>
                    <th>Mốc giá gốc</th>
                    <th>Bảng giá các khung giờ</th>
                    <th>Trạng thái</th>
                    <th>Thao tác quản lý</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCourts.map((c) => {
                    const isBusy = busyKey === `court-${c.id}`;
                    const refPrice = getCourtReferencePrice(c);
                    const slotVals = SLOT_HOURS.map((h) => getCourtSlotPrice(c, h));
                    const minPrice = Math.min(...slotVals);
                    const maxPrice = Math.max(...slotVals);

                    return (
                      <tr key={c.id}>
                        <td><strong>#{c.id}</strong></td>
                        <td>
                          <span className="cluster-badge">{c.clusterName}</span>
                          <div className="court-meta">
                            <MapPinIcon size={13} className="meta-pin-icon" />
                            <span>{c.clusterAddress}</span>
                          </div>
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
                          <div className="court-price-display">
                            <strong>
                              {minPrice === maxPrice
                                ? `${minPrice.toLocaleString('vi-VN')}đ/h`
                                : `${minPrice.toLocaleString('vi-VN')} – ${maxPrice.toLocaleString('vi-VN')}đ/h`}
                            </strong>
                            <div className="court-meta">
                              {minPrice === maxPrice
                                ? 'Đồng giá 16 khung giờ'
                                : `Giá dao động theo khung giờ (${minPrice / 1000}k ~ ${maxPrice / 1000}k)`}
                            </div>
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
                            {c.status === 'ACTIVE' ? 'Bảo trì' : 'Kích hoạt'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: QUẢN LÝ ĐIỂM SÂN ===================== */}
      {activeAdminTab === 'clusters' && (
        <div className="admin-tab-pane">
          <div>
            <h2 className="section-title">Quản lý Điểm sân (Bảng court_clusters)</h2>
            <p className="muted">
              Mỗi điểm sân đại diện cho một cơ sở hoạt động, quản lý địa chỉ, tiện ích và các sân cầu lông con trực thuộc.
            </p>

            <form onSubmit={handleAddCluster} className="pricing-card">
              <div className="pricing-card-header">
                <strong>Thêm Điểm sân mới</strong>
              </div>
              <div className="pricing-grid-row">
                <label className="field">
                  <span>Tên điểm sân</span>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Điểm Sân Bình Thạnh"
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
                    placeholder="Ví dụ: 6 sân thảm BWF, có bãi xe hơi miễn phí, máy lạnh"
                    value={newClusterDesc}
                    onChange={(e) => setNewClusterDesc(e.target.value)}
                  />
                </label>
              </div>
              <div className="pricing-card-actions">
                <span className="muted">Điểm sân mới sẽ xuất hiện ngay trong danh sách quản lý sân và lịch đặt.</span>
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
                    <th>Mã điểm sân</th>
                    <th>Tên điểm sân</th>
                    <th>Địa chỉ vị trí</th>
                    <th>Thông tin mô tả &amp; Tiện ích</th>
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
                            <span className="court-meta">
                              <MapPinIcon size={13} className="meta-pin-icon" />
                              <span>{cluster.address}</span>
                            </span>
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
                          <span className="cluster-badge">{courtCount} sân con</span>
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
                            <>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setViewingCluster(cluster)}
                                title="Mở xem chi tiết điểm sân dưới dạng modal"
                              >
                                <InfoIcon size={13} />
                                <span>Chi tiết</span>
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setEditingCluster(cluster)}
                              >
                                Sửa điểm sân
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                  setFilterClusterId(cluster.id);
                                  setActiveAdminTab('courts');
                                }}
                                title="Xem và quản lý các sân con thuộc điểm sân này"
                              >
                                <span>Quản lý {courtCount} sân con</span>
                                <ChevronRightIcon size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn-danger"
                                disabled={busyKey === `delete-cluster-${cluster.id}`}
                                onClick={() => void handleDeleteCluster(cluster)}
                                title="Xóa điểm sân"
                              >
                                <TrashIcon size={13} />
                                <span>Xóa</span>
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
        </div>
      )}

      {/* ===================== TAB 3: QUẢN LÝ & DUYỆT ĐƠN ĐẶT SÂN ===================== */}
      {activeAdminTab === 'bookings' && (
        <div className="admin-tab-pane">
          <div>
            <div className="toolbar">
              <div>
                <h2 className="section-title">Quản lý &amp; Duyệt đơn đặt sân</h2>
                <p className="muted">Xác nhận, hoàn thành hoặc hủy các đơn đặt lịch của khách hàng.</p>
              </div>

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

            {/* BỘ LỌC TRẠNG THÁI ĐƠN HÀNG */}
            <div className="cluster-tabs" style={{ marginTop: '10px' }}>
              <button
                type="button"
                className={filterBookingStatus === 'ALL' ? 'active' : ''}
                onClick={() => setFilterBookingStatus('ALL')}
              >
                Tất cả đơn ({bookings.length})
              </button>
              <button
                type="button"
                className={filterBookingStatus === 'PENDING' ? 'active' : ''}
                onClick={() => setFilterBookingStatus('PENDING')}
              >
                Chờ xác nhận ({bookings.filter((b) => b.status === 'PENDING').length})
              </button>
              <button
                type="button"
                className={filterBookingStatus === 'CONFIRMED' ? 'active' : ''}
                onClick={() => setFilterBookingStatus('CONFIRMED')}
              >
                Đã xác nhận ({bookings.filter((b) => b.status === 'CONFIRMED').length})
              </button>
              <button
                type="button"
                className={filterBookingStatus === 'COMPLETED' ? 'active' : ''}
                onClick={() => setFilterBookingStatus('COMPLETED')}
              >
                Hoàn thành ({bookings.filter((b) => b.status === 'COMPLETED').length})
              </button>
              <button
                type="button"
                className={filterBookingStatus === 'CANCELLED' ? 'active' : ''}
                onClick={() => setFilterBookingStatus('CANCELLED')}
              >
                Đã hủy ({bookings.filter((b) => b.status === 'CANCELLED').length})
              </button>
            </div>

            {visibleBookings.length === 0 ? (
              <p className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>
                Không có đơn đặt sân nào khớp với bộ lọc hiện tại.
              </p>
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
                    {visibleBookings.map((b) => {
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
        </div>
      )}

      {/* ===================== MODAL 1: CHI TIẾT ĐIỂM SÂN ===================== */}
      {viewingCluster && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingCluster(null);
          }}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-cluster-detail-title"
          >
            <div className="modal-header">
              <div className="modal-header-title">
                <ClusterIcon size={20} />
                <h3 id="modal-cluster-detail-title">Chi tiết: {viewingCluster.name}</h3>
                <span className="cluster-badge">
                  {courts.filter((c) => c.clusterId === viewingCluster.id).length} sân trực thuộc
                </span>
              </div>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setViewingCluster(null)}
                aria-label="Đóng modal"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-detail-info-card">
                <div className="modal-detail-row">
                  <strong>Mã điểm sân:</strong>
                  <span>#{viewingCluster.id}</span>
                </div>
                <div className="modal-detail-row">
                  <strong>Địa chỉ vị trí:</strong>
                  <span>
                    <MapPinIcon size={13} className="meta-pin-icon" /> {viewingCluster.address}
                  </span>
                </div>
                <div className="modal-detail-row">
                  <strong>Mô tả tiện ích:</strong>
                  <span>{viewingCluster.description || 'Chưa có thông tin tiện ích bổ sung.'}</span>
                </div>
              </div>

              <div>
                <div className="modal-courts-list-title">
                  <h4>Danh sách sân cầu lông trực thuộc</h4>
                  <span className="muted">
                    {courts.filter((c) => c.clusterId === viewingCluster.id).length} sân
                  </span>
                </div>

                {courts.filter((c) => c.clusterId === viewingCluster.id).length === 0 ? (
                  <p className="muted" style={{ margin: '12px 0' }}>
                    Chưa có sân con nào được tạo trong điểm sân này.
                  </p>
                ) : (
                  <div className="table-scroll" style={{ marginTop: '8px' }}>
                    <table className="modal-courts-table">
                      <thead>
                        <tr>
                          <th>Tên sân</th>
                          <th>Vị trí</th>
                          <th>Mốc giá gốc</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {courts
                          .filter((c) => c.clusterId === viewingCluster.id)
                          .map((court) => (
                            <tr key={court.id}>
                              <td><strong>{court.name}</strong></td>
                              <td><span className="muted">{court.locationDetail || '—'}</span></td>
                              <td><strong>{court.pricePerHour.toLocaleString('vi-VN')}đ/h</strong></td>
                              <td>
                                <span className={`status-pill ${court.status === 'ACTIVE' ? 'status-confirmed' : 'status-cancelled'}`}>
                                  {court.status === 'ACTIVE' ? 'Hoạt động' : 'Bảo trì'}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn-card-action"
                                  onClick={() => {
                                    setViewingCluster(null);
                                    setActiveAdminTab('courts');
                                    startEditCourt(court);
                                  }}
                                  title="Chỉnh sửa sân này"
                                >
                                  <EditIcon size={12} />
                                  <span>Sửa sân</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-card-action"
                onClick={() => {
                  const toEdit = viewingCluster;
                  setViewingCluster(null);
                  setEditingClusterModal(toEdit);
                }}
              >
                <EditIcon size={14} />
                <span>Sửa thông tin</span>
              </button>
              <button
                type="button"
                className="btn-card-action btn-action-danger"
                onClick={() => void handleDeleteCluster(viewingCluster)}
              >
                <TrashIcon size={14} />
                <span>Xóa điểm sân</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setViewingCluster(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL 2: THÊM ĐIỂM SÂN MỚI ===================== */}
      {isAddingClusterModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddingClusterModal(false);
          }}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-create-cluster-title"
          >
            <form onSubmit={handleCreateClusterFromModal}>
              <div className="modal-header">
                <div className="modal-header-title">
                  <PlusIcon size={20} />
                  <h3 id="modal-create-cluster-title">Thêm Điểm sân mới</h3>
                </div>
                <button
                  type="button"
                  className="btn-modal-close"
                  onClick={() => setIsAddingClusterModal(false)}
                  aria-label="Đóng modal"
                >
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
                <label className="field">
                  <span>Tên điểm sân</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="Ví dụ: Điểm Sân Bình Thạnh"
                    value={newClusterTitle}
                    onChange={(e) => setNewClusterTitle(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Địa chỉ vị trí điểm sân</span>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: 120 Điện Biên Phủ, Phường 25, Quận Bình Thạnh, TP.HCM"
                    value={newClusterAddress}
                    onChange={(e) => setNewClusterAddress(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Mô tả tiện ích / Ghi chú cơ sở</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: 6 sân thảm BWF cao cấp, có bãi đậu ô tô và máy lạnh"
                    value={newClusterDesc}
                    onChange={(e) => setNewClusterDesc(e.target.value)}
                  />
                </label>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsAddingClusterModal(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={busyKey === 'create-cluster'}
                >
                  {busyKey === 'create-cluster' ? 'Đang thêm...' : 'Thêm điểm sân'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL 3: SỬA ĐIỂM SÂN ===================== */}
      {editingClusterModal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingClusterModal(null);
          }}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-edit-cluster-title"
          >
            <form onSubmit={handleUpdateClusterFromModal}>
              <div className="modal-header">
                <div className="modal-header-title">
                  <EditIcon size={20} />
                  <h3 id="modal-edit-cluster-title">Chỉnh sửa: {editingClusterModal.name}</h3>
                </div>
                <button
                  type="button"
                  className="btn-modal-close"
                  onClick={() => setEditingClusterModal(null)}
                  aria-label="Đóng modal"
                >
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
                <label className="field">
                  <span>Tên điểm sân</span>
                  <input
                    type="text"
                    required
                    value={editingClusterModal.name}
                    onChange={(e) =>
                      setEditingClusterModal({
                        ...editingClusterModal,
                        name: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Địa chỉ vị trí điểm sân</span>
                  <input
                    type="text"
                    required
                    value={editingClusterModal.address}
                    onChange={(e) =>
                      setEditingClusterModal({
                        ...editingClusterModal,
                        address: e.target.value,
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Mô tả tiện ích / Ghi chú cơ sở</span>
                  <input
                    type="text"
                    value={editingClusterModal.description}
                    onChange={(e) =>
                      setEditingClusterModal({
                        ...editingClusterModal,
                        description: e.target.value,
                      })
                    }
                  />
                </label>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditingClusterModal(null)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={busyKey === `cluster-${editingClusterModal.id}`}
                >
                  {busyKey === `cluster-${editingClusterModal.id}` ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
