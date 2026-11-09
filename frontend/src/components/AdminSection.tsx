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
import {
  BookingIcon,
  ChevronRightIcon,
  CloseIcon,
  ClusterIcon,
  CourtIcon,
  EditIcon,
  InfoIcon,
  LockIcon,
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

export type AdminTabKey = 'courts' | 'bookings';

export function AdminSection() {
  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabKey>('courts');

  const [clusters, setClusters] = useState<CourtClusterDto[]>([]);
  const [courts, setCourts] = useState<CourtDto[]>([]);
  const [bookings, setBookings] = useState<BookingListItemDto[]>([]);
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterClusterId, setFilterClusterId] = useState<number | 'ALL'>('ALL');
  const [filterBookingStatus, setFilterBookingStatus] = useState<BookingStatus | 'ALL'>('ALL');

  // Accordion state cho Điểm sân (mặc định mở rộng để xem chi tiết)
  const [expandedClusterIds, setExpandedClusterIds] = useState<number[]>([]);
  const [showAddCourtForm, setShowAddCourtForm] = useState(false);

  // Form tạo Điểm sân mới
  const [newClusterTitle, setNewClusterTitle] = useState('');
  const [newClusterAddress, setNewClusterAddress] = useState('');
  const [newClusterDesc, setNewClusterDesc] = useState('');
  const [editingCluster, setEditingCluster] = useState<CourtClusterDto | null>(null);

  // Modal states cho Điểm sân (Detail / Add / Edit)
  const [viewingCluster, setViewingCluster] = useState<CourtClusterDto | null>(null);
  const [isAddingClusterModal, setIsAddingClusterModal] = useState(false);
  const [editingClusterModal, setEditingClusterModal] = useState<CourtClusterDto | null>(null);

  // Form tạo Sân mới (Auto-show 16 khung giờ)
  const [newClusterId, setNewClusterId] = useState<number>(1);
  const [newName, setNewName] = useState('');
  const [newLocationDetail, setNewLocationDetail] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('70000');
  const [newSlotPrices, setNewSlotPrices] = useState<SlotPricesMap>(() =>
    createDefaultSlotPrices(70000),
  );

  // State chỉnh sửa Sân (Auto-show 16 khung giờ)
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
        setExpandedClusterIds((prev) =>
          prev.length === 0 ? clusterList.map((c) => c.id) : prev,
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

  const visibleClusters = useMemo(() => {
    if (filterClusterId === 'ALL') return clusters;
    return clusters.filter((c) => c.id === filterClusterId);
  }, [clusters, filterClusterId]);

  const visibleCourts = useMemo(() => {
    if (filterClusterId === 'ALL') return courts;
    return courts.filter((c) => c.clusterId === filterClusterId);
  }, [courts, filterClusterId]);

  const visibleBookings = useMemo(() => {
    if (filterBookingStatus === 'ALL') return bookings;
    return bookings.filter((b) => b.status === filterBookingStatus);
  }, [bookings, filterBookingStatus]);

  const toggleClusterExpand = (clusterId: number) => {
    setExpandedClusterIds((prev) =>
      prev.includes(clusterId) ? prev.filter((id) => id !== clusterId) : [...prev, clusterId],
    );
  };

  const expandAllClusters = () => {
    setExpandedClusterIds(clusters.map((c) => c.id));
  };

  const collapseAllClusters = () => {
    setExpandedClusterIds([]);
  };

  const toggleNewSlotAvailable = (hour: number) => {
    setNewSlotPrices((prev) => {
      const currentPrice = prev[hour] ?? 0;
      if (currentPrice > 0) {
        return { ...prev, [hour]: 0 };
      } else {
        const base = Number(newBasePrice) > 0 ? Number(newBasePrice) : 70000;
        return { ...prev, [hour]: base };
      }
    });
  };

  const toggleEditSlotAvailable = (hour: number) => {
    if (!editingCourt) return;
    const currentPrice = editingCourt.slotPrices[hour] ?? 0;
    const base = Number(editingCourt.basePrice) > 0 ? Number(editingCourt.basePrice) : 70000;
    const nextPrice = currentPrice > 0 ? 0 : base;
    setEditingCourt({
      ...editingCourt,
      slotPrices: {
        ...editingCourt.slotPrices,
        [hour]: nextPrice,
      },
    });
  };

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
        `Không thể xóa điểm sân "${cluster.name}" vì vẫn còn ${courtCount} sân trực thuộc. Vui lòng chuyển hoặc xóa các sân trước khi xóa điểm sân.`,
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

      {/* THANH CHUYỂN TAB ĐIỀU KHIỂN: ĐIỂM SÂN & SÂN / ĐƠN ĐẶT */}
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
          <span>Quản lý Điểm sân &amp; Sân</span>
          <span className="tab-count-badge">{courts.length} sân • {clusters.length} điểm sân</span>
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

      {/* ===================== TAB 1: QUẢN LÝ ĐIỂM SÂN & SÂN (ACCORDION) ===================== */}
      {activeAdminTab === 'courts' && (
        <div className="admin-tab-pane">
          {/* HEADER TOOLBAR CỦA TAB QUẢN LÝ ĐIỂM SÂN & SÂN */}
          <div className="toolbar">
            <div>
              <h2 className="section-title">Quản lý Điểm sân &amp; Sân</h2>
              <p className="muted">
                Quản lý các điểm sân (cơ sở) và danh sách sân trực thuộc, cấu hình bảng giá chi tiết 16 khung giờ (06h – 22h). Bấm mở từng điểm sân để xem chi tiết và giá từng khung giờ.
              </p>
            </div>

            <div className="toolbar-controls">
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

              <button
                type="button"
                className="btn-secondary btn-icon-label"
                onClick={() => setShowAddCourtForm(true)}
              >
                <PlusIcon size={16} />
                <span>Thêm sân mới</span>
              </button>

              {clusters.length > 0 && (
                <div className="action-group">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={expandAllClusters}
                    title="Mở rộng tất cả điểm sân"
                  >
                    Mở rộng tất cả
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={collapseAllClusters}
                    title="Thu gọn tất cả điểm sân"
                  >
                    Thu gọn tất cả
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* TAB LỌC NHANH THEO ĐIỂM SÂN */}
          {clusters.length > 0 && (
            <div className="cluster-tabs">
              <button
                type="button"
                className={filterClusterId === 'ALL' ? 'active' : ''}
                onClick={() => setFilterClusterId('ALL')}
              >
                Tất cả điểm sân ({courts.length} sân)
              </button>
              {clusters.map((cluster) => {
                const count = courts.filter((c) => c.clusterId === cluster.id).length;
                return (
                  <button
                    key={cluster.id}
                    type="button"
                    className={filterClusterId === cluster.id ? 'active' : ''}
                    onClick={() => setFilterClusterId(cluster.id)}
                  >
                    {cluster.name} ({count} sân)
                  </button>
                );
              })}
            </div>
          )}

          {/* DANH SÁCH ĐIỂM SÂN DẠNG ACCORDION */}
          <div className="venue-accordion-list">
            {visibleClusters.map((cluster) => {
              const isOpen = expandedClusterIds.includes(cluster.id);
              const clusterCourts = courts.filter((c) => c.clusterId === cluster.id);

              return (
                <div
                  key={cluster.id}
                  className={`venue-accordion-item ${isOpen ? 'is-expanded' : ''}`}
                >
                  {/* ACCORDION HEADER */}
                  <div
                    className="venue-accordion-header"
                    onClick={() => toggleClusterExpand(cluster.id)}
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleClusterExpand(cluster.id);
                      }
                    }}
                  >
                    <div className="venue-accordion-title-group">
                      <span
                        className={`venue-accordion-chevron ${isOpen ? 'is-open' : ''}`}
                        aria-hidden="true"
                      >
                        <ChevronRightIcon size={14} />
                      </span>
                      <strong className="venue-accordion-name">{cluster.name}</strong>
                      <span className="cluster-badge">{clusterCourts.length} sân</span>
                      <span className="venue-accordion-header-address">
                        <MapPinIcon size={13} className="meta-pin-icon" />
                        <span>{cluster.address}</span>
                      </span>
                    </div>

                    <div
                      className="venue-accordion-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn-card-action"
                        onClick={() => {
                          setNewClusterId(cluster.id);
                          setShowAddCourtForm(true);
                        }}
                        title="Thêm sân mới vào điểm sân này"
                      >
                        <PlusIcon size={13} />
                        <span>Thêm sân</span>
                      </button>
                      <button
                        type="button"
                        className="btn-card-action btn-action-primary"
                        onClick={() => setViewingCluster(cluster)}
                        title="Xem chi tiết điểm sân dưới dạng modal"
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

                  {/* ACCORDION CONTENT (EXPAND TO SHOW COURTS & 16-HOUR PRICING STRIP) */}
                  <div className="venue-accordion-collapse">
                    <div className="venue-accordion-collapse-inner">
                      <div className="venue-accordion-content">
                      <div className="venue-accordion-meta-bar">
                        <div className="meta-address">
                          <MapPinIcon size={14} className="meta-pin-icon" />
                          <span>{cluster.address}</span>
                        </div>
                        {cluster.description && (
                          <div className="meta-desc">{cluster.description}</div>
                        )}
                      </div>

                      {clusterCourts.length === 0 ? (
                        <div className="empty-courts-notice">
                          <span>Chưa có sân nào trong điểm sân này.</span>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              setNewClusterId(cluster.id);
                              setShowAddCourtForm(true);
                            }}
                          >
                            <PlusIcon size={14} />
                            <span>Thêm sân ngay</span>
                          </button>
                        </div>
                      ) : (
                        <div className="court-cards-list">
                          {clusterCourts.map((court) => {
                            const isBusy = busyKey === `court-${court.id}`;
                            const refPrice = getCourtReferencePrice(court);
                            const slotVals = SLOT_HOURS.map((h) => getCourtSlotPrice(court, h));
                            const activeSlotVals = slotVals.filter((v) => v > 0);
                            const minPrice = activeSlotVals.length > 0 ? Math.min(...activeSlotVals) : court.pricePerHour;
                            const maxPrice = activeSlotVals.length > 0 ? Math.max(...activeSlotVals) : court.pricePerHour;

                            return (
                              <div key={court.id} className="court-item-card">
                                <div className="court-item-header">
                                  <div className="court-item-title-row">
                                    <strong className="court-item-name">{court.name}</strong>
                                    {court.locationDetail && (
                                      <span className="court-item-location">
                                        • {court.locationDetail}
                                      </span>
                                    )}
                                    <span className="court-item-ref-price">
                                      Mốc gốc: <strong>{refPrice.toLocaleString('vi-VN')}đ/h</strong>
                                    </span>
                                    <span
                                      className={`status-pill ${
                                        court.status === 'ACTIVE'
                                          ? 'status-confirmed'
                                          : 'status-cancelled'
                                      }`}
                                    >
                                      {court.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đang bảo trì'}
                                    </span>
                                  </div>

                                  <div className="court-item-actions">
                                    <button
                                      type="button"
                                      className="btn-card-action"
                                      disabled={isBusy || loading}
                                      onClick={() => startEditCourt(court)}
                                      title="Chỉnh sửa thông tin sân và bảng giá 16 khung giờ"
                                    >
                                      <EditIcon size={13} />
                                      <span>Sửa sân &amp; Giá</span>
                                    </button>
                                    <button
                                      type="button"
                                      className={
                                        court.status === 'ACTIVE'
                                          ? 'btn-card-action btn-action-danger'
                                          : 'btn-card-action btn-action-primary'
                                      }
                                      disabled={isBusy || loading}
                                      onClick={() => void handleToggleCourtStatus(court)}
                                    >
                                      {court.status === 'ACTIVE' ? 'Bảo trì' : 'Kích hoạt'}
                                    </button>
                                  </div>
                                </div>

                                {/* BẢNG GIÁ CHI TIẾT 16 KHUNG GIỜ CỦA SÂN (PRICING STRIP) */}
                                <div className="court-hourly-section">
                                  <div className="court-hourly-strip-header">
                                    <span>Bảng giá 16 khung giờ (06h – 22h)</span>
                                    <span className="muted">
                                      {minPrice === maxPrice
                                        ? `Đồng giá ${minPrice / 1000}k/h`
                                        : `Dao động: ${minPrice / 1000}k ~ ${maxPrice / 1000}k/h`}
                                    </span>
                                  </div>

                                  <div className="court-slots-grid">
                                    {SLOT_HOURS.map((hour) => {
                                      const slotPrice = getCourtSlotPrice(court, hour);
                                      const isLocked = slotPrice <= 0;
                                      const trend = getSlotPriceTrend(slotPrice, refPrice);

                                      let pillCls = 'court-slot-pill';
                                      if (isLocked) pillCls += ' slot-disabled';
                                      else if (trend === 'down') pillCls += ' slot-trend-down';
                                      else if (trend === 'up') pillCls += ' slot-trend-up';

                                      return (
                                        <div
                                          key={hour}
                                          className={pillCls}
                                          title={
                                            isLocked
                                              ? `${String(hour).padStart(2, '0')}h–${String(hour + 1).padStart(2, '0')}h: Khung giờ khóa`
                                              : `${String(hour).padStart(2, '0')}h–${String(hour + 1).padStart(2, '0')}h: ${slotPrice.toLocaleString('vi-VN')}đ/h`
                                          }
                                        >
                                          <span className="court-slot-hour">
                                            {String(hour).padStart(2, '0')}h
                                          </span>
                                          <span className="court-slot-price">
                                            {formatCompactVnd(slotPrice)}
                                          </span>
                                          {!isLocked && trend !== 'same' && (
                                            <span className={`court-slot-indicator ${trend}`}>
                                              {trend === 'down' ? '↓' : '↑'}
                                            </span>
                                          )}
                                          {isLocked && (
                                            <span className="court-slot-indicator lock">
                                              <LockIcon size={9} />
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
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
                    Chưa có sân nào được tạo trong điểm sân này.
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
      {/* ===================== MODAL 4: THÊM SÂN MỚI ===================== */}
      {showAddCourtForm && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddCourtForm(false);
          }}
        >
          <div
            className="modal-dialog modal-dialog-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-add-court-title"
          >
            <form onSubmit={handleAddCourt}>
              <div className="modal-header">
                <div className="modal-header-title">
                  <CourtIcon size={20} />
                  <h3 id="modal-add-court-title">Thêm Sân mới vào Điểm sân</h3>
                  <span className="avg-preview-badge">
                    Mốc gốc: <strong>{newRefPreview.toLocaleString('vi-VN')}đ/h</strong>
                    {!newBasePrice && ' (Tự lấy giá thấp nhất)'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-modal-close"
                  onClick={() => setShowAddCourtForm(false)}
                  aria-label="Đóng modal"
                >
                  <CloseIcon size={16} />
                </button>
              </div>

              <div className="modal-body">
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
                    <span>Tên sân</span>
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

                {/* BẢNG GIÁ 16 KHUNG GIỜ VỚI NÚT KHÓA/MỞ CHUẨN */}
                <div className="hourly-editor-section">
                  <div className="hourly-editor-header">
                    <div>
                      <span className="hourly-editor-title">Bảng giá chi tiết 16 khung giờ trong ngày (06h – 22h)</span>
                      <span className="hourly-editor-hint">
                        (Mặc định tất cả khung giờ khả dụng; nhấn [Khóa] để tạm dừng nhận đặt trong khung giờ tương ứng)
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
                      const isLocked = price <= 0;
                      const trend = getSlotPriceTrend(price, newRefPreview);
                      return (
                        <div key={hour} className={`hourly-cell ${isLocked ? 'is-disabled' : ''}`}>
                          <div className="hourly-cell-top">
                            <strong>{String(hour).padStart(2, '0')}h – {String(hour + 1).padStart(2, '0')}h</strong>
                            <div className="hourly-cell-status-row">
                              {!isLocked && trend !== 'same' && (
                                <span
                                  className={`slot-corner-badge legend-corner-badge ${
                                    trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {trend === 'down' ? <TrendDownIcon size={9} /> : <TrendUpIcon size={9} />}
                                </span>
                              )}
                              <button
                                type="button"
                                className={`slot-avail-toggle ${isLocked ? 'is-locked' : ''}`}
                                onClick={() => toggleNewSlotAvailable(hour)}
                                title={isLocked ? 'Khung giờ đang bị khóa. Nhấn để mở lại' : 'Nhấn để khóa khung giờ này'}
                              >
                                {isLocked ? (
                                  <span>Mở</span>
                                ) : (
                                  <>
                                    <LockIcon size={10} />
                                    <span>Khóa</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            placeholder={isLocked ? 'Khóa' : 'Giá'}
                            value={isLocked ? 0 : price}
                            disabled={isLocked}
                            onChange={(e) =>
                              setNewSlotPrices((prev) => ({
                                ...prev,
                                [hour]: Number(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <span className="muted" style={{ marginRight: 'auto', fontSize: '12.5px' }}>
                  Sân mới thêm sẽ hiển thị ngay trên bảng lịch đặt sân của khách hàng.
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddCourtForm(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={busyKey === 'create-court'}
                >
                  {busyKey === 'create-court' ? 'Đang thêm...' : 'Thêm sân mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL 5: CHỈNH SỬA SÂN & BẢNG GIÁ ===================== */}
      {editingCourt && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingCourt(null);
          }}
        >
          <div
            className="modal-dialog modal-dialog-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-edit-court-title"
          >
            <div className="modal-header">
              <div className="modal-header-title">
                <CourtIcon size={20} />
                <h3 id="modal-edit-court-title">
                  Chỉnh sửa sân #{editingCourt.id}: {editingCourt.name}
                </h3>
                <span className="avg-preview-badge">
                  Mốc gốc so sánh:{' '}
                  <strong>
                    {resolveRefPrice(editingCourt.basePrice, editingCourt.slotPrices).toLocaleString('vi-VN')}đ/h
                  </strong>
                </span>
              </div>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setEditingCourt(null)}
                aria-label="Đóng modal"
              >
                <CloseIcon size={16} />
              </button>
            </div>

            <div className="modal-body">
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
                    required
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

              {/* BẢNG GIÁ CHI TIẾT 16 KHUNG GIỜ VỚI NÚT KHÓA/MỞ CHUẨN */}
              <div className="hourly-editor-section">
                <div className="hourly-editor-header">
                  <div>
                    <span className="hourly-editor-title">Bảng giá chi tiết 16 khung giờ (06h – 22h)</span>
                    <span className="hourly-editor-hint">
                      (Chỉnh sửa giá trực tiếp cho từng giờ; nhấn [Khóa] để tạm dừng nhận đặt trong khung giờ tương ứng)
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
                    const isLocked = price <= 0;
                    const ref = resolveRefPrice(editingCourt.basePrice, editingCourt.slotPrices);
                    const trend = getSlotPriceTrend(price, ref);
                    return (
                      <div key={hour} className={`hourly-cell ${isLocked ? 'is-disabled' : ''}`}>
                        <div className="hourly-cell-top">
                          <strong>{String(hour).padStart(2, '0')}h – {String(hour + 1).padStart(2, '0')}h</strong>
                          <div className="hourly-cell-status-row">
                            {!isLocked && trend !== 'same' && (
                              <span
                                className={`slot-corner-badge legend-corner-badge ${
                                  trend === 'down' ? 'slot-corner-down' : 'slot-corner-up'
                                }`}
                                aria-hidden="true"
                              >
                                {trend === 'down' ? <TrendDownIcon size={9} /> : <TrendUpIcon size={9} />}
                              </span>
                            )}
                            <button
                              type="button"
                              className={`slot-avail-toggle ${isLocked ? 'is-locked' : ''}`}
                              onClick={() => toggleEditSlotAvailable(hour)}
                              title={isLocked ? 'Khung giờ đang bị khóa. Nhấn để mở lại' : 'Nhấn để khóa khung giờ này'}
                            >
                              {isLocked ? (
                                <span>Mở</span>
                              ) : (
                                <>
                                  <LockIcon size={10} />
                                  <span>Khóa</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          placeholder={isLocked ? 'Khóa' : 'Giá'}
                          value={isLocked ? 0 : price}
                          disabled={isLocked}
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
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <span className="muted" style={{ marginRight: 'auto', fontSize: '12.5px' }}>
                Thay đổi giá sẽ áp dụng cho tất cả lượt đặt sân mới.
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditingCourt(null)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={busyKey === `court-${editingCourt.id}`}
                onClick={() => void handleSaveEditingCourt()}
              >
                {busyKey === `court-${editingCourt.id}` ? 'Đang lưu...' : 'Lưu cấu hình sân'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
