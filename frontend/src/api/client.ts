/** Vai trò tài khoản trong hệ thống. */
export type UserRole = 'CUSTOMER' | 'ADMIN';
/** Trạng thái sân cầu lông. */
export type CourtStatus = 'ACTIVE' | 'MAINTENANCE';
/** Trạng thái vòng đời đơn đặt sân. */
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
/** Thao tác cập nhật trạng thái đơn đặt sân. */
export type BookingAction = 'CONFIRM' | 'COMPLETE' | 'CANCEL';
/** Bản đồ ánh xạ giờ bắt đầu (6..21) sang đơn giá (VNĐ). */
export type SlotPricesMap = Record<number, number>;

/** Danh sách 16 khung giờ hoạt động trong ngày: từ 06:00 (6) đến 21:00–22:00 (21). */
export const SLOT_HOURS = Array.from({ length: 16 }, (_, idx) => idx + 6); // 6..21

/** DTO thông tin tài khoản người dùng. */
export interface UserDto {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
}

/** DTO thông tin Điểm sân (cơ sở). */
export interface CourtClusterDto {
  id: number;
  name: string;
  address: string;
  description: string;
}

/** DTO thông tin Sân cầu lông kèm thông tin Điểm sân và bảng giá 16 khung giờ. */
export interface CourtDto {
  id: number;
  clusterId: number;
  clusterName: string;
  clusterAddress: string;
  clusterDescription: string;
  name: string;
  locationDetail: string;
  pricePerHour: number;
  slotPrices: SlotPricesMap;
  status: CourtStatus;
}

/** DTO tình trạng lịch sân theo ngày (bổ sung danh sách giờ đã đặt). */
export interface CourtAvailabilityDto extends CourtDto {
  bookedHours: number[];
}

/** DTO đơn đặt sân cơ bản. */
export interface BookingDto {
  id: number;
  userId: number;
  courtId: number;
  bookingDate: string;
  slotHours: number[];
  totalPrice: number;
  status: BookingStatus;
}

/** DTO đơn đặt sân chi tiết hiển thị ở bảng Khách hàng / Quản lý sân. */
export interface BookingListItemDto extends BookingDto {
  clusterId: number;
  clusterName: string;
  clusterAddress: string;
  courtName: string;
  locationDetail: string;
  customerName: string;
  customerEmail: string;
  createdAt: string;
}

/** Xu hướng giá của một khung giờ so với giá gốc tham chiếu. */
export type PriceTrend = 'down' | 'up' | 'same' | 'disabled';

/** Lấy đơn giá của khung giờ `hour` trên sân; trả về `0` nếu khung giờ bị khóa. */
export function getCourtSlotPrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
  hour: number,
): number {
  const raw =
    court.slotPrices?.[hour] ??
    (court.slotPrices as Record<string, number> | undefined)?.[String(hour)];
  if (raw === 0) return 0;
  return typeof raw === 'number' && raw > 0 ? raw : court.pricePerHour;
}

/** Kiểm tra khung giờ `hour` có đang mở để đặt hay không (giá > 0). */
export function isSlotAvailable(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
  hour: number,
): boolean {
  return getCourtSlotPrice(court, hour) > 0;
}

/** Tìm đơn giá nhỏ nhất trong các khung giờ khả dụng của sân. */
export function getCourtMinPrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
): number {
  const valid = SLOT_HOURS.map((hour) => getCourtSlotPrice(court, hour)).filter((p) => p > 0);
  return valid.length > 0 ? Math.min(...valid) : court.pricePerHour;
}

/** Lấy giá gốc tham chiếu để so sánh tăng/giảm giá giữa các khung giờ. */
export function getCourtReferencePrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
): number {
  const minPrice = getCourtMinPrice(court);
  return typeof court.pricePerHour === 'number' && court.pricePerHour > 0
    ? court.pricePerHour
    : minPrice;
}

/** Xác định xu hướng giá (`down` / `up` / `same` / `disabled`) so với giá tham chiếu. */
export function getSlotPriceTrend(
  slotPrice: number,
  referencePrice: number,
): PriceTrend {
  if (slotPrice <= 0) return 'disabled';
  if (referencePrice <= 0 || slotPrice === referencePrice) return 'same';
  return slotPrice < referencePrice ? 'down' : 'up';
}

/** Tính đơn giá trung bình của các khung giờ đang mở trên sân. */
export function getCourtAveragePrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
): number {
  let sum = 0;
  let count = 0;
  for (const hour of SLOT_HOURS) {
    const p = getCourtSlotPrice(court, hour);
    if (p > 0) {
      sum += p;
      count += 1;
    }
  }
  return count > 0 ? Math.round(sum / count) : 0;
}

/** Tính phần trăm chênh lệch của một khung giờ so với giá trung bình. */
export function getSlotPriceDeltaPct(slotPrice: number, avgPrice: number): number {
  if (avgPrice <= 0 || slotPrice <= 0) return 0;
  return Math.round(((slotPrice - avgPrice) / avgPrice) * 100);
}

/** Định dạng gọn giá tiền sang dạng `80k`, `85,5k` hoặc `Khóa` khi `amount <= 0`. */
export function formatCompactVnd(amount: number): string {
  if (amount <= 0) return 'Khóa';
  const inThousands = amount / 1000;
  if (Number.isInteger(inThousands)) {
    return `${inThousands}k`;
  }
  return `${inThousands.toFixed(1).replace('.', ',')}k`;
}

/** Tạo bảng giá 16 khung giờ theo 3 mức (Sáng 06-10h, Ngày 10-17h, Tối 17-22h). */
export function buildTierSlotPrices(
  morningPrice: number,
  dayPrice: number,
  eveningPrice: number,
): SlotPricesMap {
  const map: SlotPricesMap = {};
  for (const hour of SLOT_HOURS) {
    if (hour < 10) {
      map[hour] = morningPrice;
    } else if (hour < 17) {
      map[hour] = dayPrice;
    } else {
      map[hour] = eveningPrice;
    }
  }
  return map;
}

/** Trích xuất bộ 3 mức giá Sáng / Ngày / Tối đại diện từ `slotPrices`. */
export function extractTierPrices(
  slotPrices: SlotPricesMap | undefined,
  fallbackPrice: number,
): { morning: number; day: number; evening: number } {
  /** Đọc đơn giá của giờ `h` từ `slotPrices` hoặc dùng giá dự phòng. */
  const get = (h: number) => {
    const val =
      slotPrices?.[h] ??
      (slotPrices as Record<string, number> | undefined)?.[String(h)];
    return typeof val === 'number' && val > 0 ? val : fallbackPrice;
  };
  return {
    morning: get(6),
    day: get(10),
    evening: get(17),
  };
}

const TOKEN_STORAGE_KEY = 'badminton_auth_token';
/** Tên sự kiện DOM phát ra khi token hết hạn / bị từ chối (HTTP 401). */
export const UNAUTHORIZED_EVENT = 'badminton:unauthorized';

/** Lớp lỗi chuẩn hóa phản hồi HTTP lỗi từ Backend API. */
export class ApiError extends Error {
  public readonly status: number;

  /** Khởi tạo đối tượng lỗi API kèm mã HTTP status và thông báo tiếng Việt. */
  public constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Đọc JWT token đã lưu trong `localStorage`. */
export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

/** Lưu JWT token vào `localStorage`. */
export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

/** Xóa JWT token khỏi `localStorage` khi đăng xuất hoặc hết phiên. */
export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

/** Trả về ngày hiện tại theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`) định dạng `YYYY-MM-DD`. */
export function getTodayInVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

/** Định dạng mảng khung giờ (ví dụ `[18, 19]`) thành `"18:00-19:00, 19:00-20:00"`. */
export function formatSlotHours(hours: number[]): string {
  return [...hours]
    .sort((a, b) => a - b)
    .map((h) => `${String(h).padStart(2, '0')}:00-${String(h + 1).padStart(2, '0')}:00`)
    .join(', ');
}

/**
 * Hàm gọi HTTP API dùng chung tới Backend:
 * - Tự động đính kèm `Content-Type: application/json` và header `Authorization: Bearer <token>`.
 * - Tự động xóa token và phát `UNAUTHORIZED_EVENT` nếu máy chủ trả về HTTP 401.
 * - Giải nén trường `data` từ JSON chuẩn của Backend hoặc ném `ApiError`.
 */
async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new ApiError(0, 'Không kết nối được tới máy chủ Backend.');
  }

  const body = (await res.json().catch(() => null)) as {
    data?: T;
    message?: string;
  } | null;

  if (!res.ok) {
    if (res.status === 401 && token) {
      clearStoredToken();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new ApiError(
      res.status,
      body?.message ?? 'Yêu cầu không thành công, vui lòng thử lại.',
    );
  }

  if (!body || !('data' in body)) {
    throw new ApiError(500, 'Phản hồi từ máy chủ không đúng định dạng.');
  }

  return body.data as T;
}

/** API `GET /api/health` — Kiểm tra trạng thái hoạt động của máy chủ Backend. */
export function fetchHealth(): Promise<{ status: string; timestamp: string }> {
  return apiRequest('/api/health');
}

/** API `POST /api/auth/register` — Đăng ký tài khoản Khách hàng mới và nhận JWT. */
export function registerCustomer(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: UserDto }> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `POST /api/auth/login` — Đăng nhập tài khoản bằng email và mật khẩu. */
export function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserDto }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `GET /api/auth/me` — Lấy thông tin tài khoản hiện tại theo JWT đang lưu. */
export function fetchCurrentUser(): Promise<{ user: UserDto }> {
  return apiRequest('/api/auth/me');
}

/** API `GET /api/courts/clusters` — Lấy danh sách toàn bộ Điểm sân. */
export function fetchClusters(): Promise<CourtClusterDto[]> {
  return apiRequest('/api/courts/clusters');
}

/** API `POST /api/courts/clusters` — Tạo mới một Điểm sân (yêu cầu quyền ADMIN). */
export function createCluster(input: {
  name: string;
  address: string;
  description?: string;
}): Promise<CourtClusterDto> {
  return apiRequest('/api/courts/clusters', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `PUT /api/courts/clusters/:id` — Cập nhật thông tin Điểm sân (yêu cầu quyền ADMIN). */
export function updateCluster(
  id: number,
  input: {
    name: string;
    address: string;
    description?: string;
  },
): Promise<CourtClusterDto> {
  return apiRequest(`/api/courts/clusters/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

/** API `DELETE /api/courts/clusters/:id` — Xóa Điểm sân chưa có sân trực thuộc (ADMIN). */
export function deleteCluster(id: number): Promise<{ message: string }> {
  return apiRequest(`/api/courts/clusters/${id}`, {
    method: 'DELETE',
  });
}

/** API `GET /api/courts` — Lấy danh sách toàn bộ Sân cầu lông. */
export function fetchCourts(): Promise<CourtDto[]> {
  return apiRequest('/api/courts');
}

/** API `GET /api/courts/availability?date=YYYY-MM-DD` — Tra cứu lịch sân trống/đã đặt theo ngày. */
export function fetchAvailability(date: string): Promise<CourtAvailabilityDto[]> {
  return apiRequest(`/api/courts/availability?date=${encodeURIComponent(date)}`);
}

/** API `POST /api/courts` — Tạo Sân mới thuộc một Điểm sân (yêu cầu quyền ADMIN). */
export function createCourt(input: {
  clusterId: number;
  name: string;
  locationDetail?: string;
  pricePerHour?: number;
  slotPrices: SlotPricesMap;
  status: CourtStatus;
}): Promise<CourtDto> {
  return apiRequest('/api/courts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `PUT /api/courts/:id` — Cập nhật thông tin, bảng giá hoặc trạng thái Sân (ADMIN). */
export function updateCourt(
  id: number,
  input: {
    clusterId: number;
    name: string;
    locationDetail?: string;
    pricePerHour?: number;
    slotPrices: SlotPricesMap;
    status: CourtStatus;
  },
): Promise<CourtDto> {
  return apiRequest(`/api/courts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

/** API `POST /api/bookings` — Đặt lịch một sân với danh sách khung giờ trong ngày. */
export function createBooking(input: {
  courtId: number;
  bookingDate: string;
  slotHours: number[];
}): Promise<BookingDto> {
  return apiRequest('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `POST /api/bookings/batch` — Đặt đồng thời nhiều sân & khung giờ trong cùng 1 transaction. */
export function createBatchBookings(input: {
  bookingDate: string;
  selections: { courtId: number; slotHours: number[] }[];
}): Promise<BookingDto[]> {
  return apiRequest('/api/bookings/batch', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** API `GET /api/bookings` — Lấy danh sách đơn đặt sân (lọc theo ngày nếu có). */
export function fetchBookings(date?: string): Promise<BookingListItemDto[]> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest(`/api/bookings${query}`);
}

/** API `PATCH /api/bookings/:id/status` — Cập nhật trạng thái đơn (`CONFIRM` / `COMPLETE` / `CANCEL`). */
export function updateBookingStatus(
  bookingId: number,
  action: BookingAction,
): Promise<BookingDto> {
  return apiRequest(`/api/bookings/${bookingId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ action }),
  });
}
