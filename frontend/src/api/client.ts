export type UserRole = 'CUSTOMER' | 'ADMIN';
export type CourtStatus = 'ACTIVE' | 'MAINTENANCE';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type BookingAction = 'CONFIRM' | 'COMPLETE' | 'CANCEL';
export type SlotPricesMap = Record<number, number>;

export const SLOT_HOURS = Array.from({ length: 16 }, (_, idx) => idx + 6); // 6..21

export interface UserDto {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface CourtClusterDto {
  id: number;
  name: string;
  address: string;
  description: string;
}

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

export interface CourtAvailabilityDto extends CourtDto {
  bookedHours: number[];
}

export interface BookingDto {
  id: number;
  userId: number;
  courtId: number;
  bookingDate: string;
  slotHours: number[];
  totalPrice: number;
  status: BookingStatus;
}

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

export type PriceTrend = 'down' | 'up' | 'same' | 'disabled';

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

export function isSlotAvailable(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
  hour: number,
): boolean {
  return getCourtSlotPrice(court, hour) > 0;
}

export function getCourtMinPrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
): number {
  const valid = SLOT_HOURS.map((hour) => getCourtSlotPrice(court, hour)).filter((p) => p > 0);
  return valid.length > 0 ? Math.min(...valid) : court.pricePerHour;
}

export function getCourtReferencePrice(
  court: Pick<CourtDto, 'pricePerHour' | 'slotPrices'>,
): number {
  const minPrice = getCourtMinPrice(court);
  return typeof court.pricePerHour === 'number' && court.pricePerHour > 0
    ? court.pricePerHour
    : minPrice;
}

export function getSlotPriceTrend(
  slotPrice: number,
  referencePrice: number,
): PriceTrend {
  if (slotPrice <= 0) return 'disabled';
  if (referencePrice <= 0 || slotPrice === referencePrice) return 'same';
  return slotPrice < referencePrice ? 'down' : 'up';
}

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

export function getSlotPriceDeltaPct(slotPrice: number, avgPrice: number): number {
  if (avgPrice <= 0 || slotPrice <= 0) return 0;
  return Math.round(((slotPrice - avgPrice) / avgPrice) * 100);
}

export function formatCompactVnd(amount: number): string {
  if (amount <= 0) return 'Khóa';
  const inThousands = amount / 1000;
  if (Number.isInteger(inThousands)) {
    return `${inThousands}k`;
  }
  return `${inThousands.toFixed(1).replace('.', ',')}k`;
}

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

export function extractTierPrices(
  slotPrices: SlotPricesMap | undefined,
  fallbackPrice: number,
): { morning: number; day: number; evening: number } {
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
export const UNAUTHORIZED_EVENT = 'badminton:unauthorized';

export class ApiError extends Error {
  public readonly status: number;

  public constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function getTodayInVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

export function formatSlotHours(hours: number[]): string {
  return [...hours]
    .sort((a, b) => a - b)
    .map((h) => `${String(h).padStart(2, '0')}:00-${String(h + 1).padStart(2, '0')}:00`)
    .join(', ');
}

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

export function fetchHealth(): Promise<{ status: string; timestamp: string }> {
  return apiRequest('/api/health');
}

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

export function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserDto }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchCurrentUser(): Promise<{ user: UserDto }> {
  return apiRequest('/api/auth/me');
}

export function fetchClusters(): Promise<CourtClusterDto[]> {
  return apiRequest('/api/courts/clusters');
}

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

export function deleteCluster(id: number): Promise<{ message: string }> {
  return apiRequest(`/api/courts/clusters/${id}`, {
    method: 'DELETE',
  });
}

export function fetchCourts(): Promise<CourtDto[]> {
  return apiRequest('/api/courts');
}

export function fetchAvailability(date: string): Promise<CourtAvailabilityDto[]> {
  return apiRequest(`/api/courts/availability?date=${encodeURIComponent(date)}`);
}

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

export function createBatchBookings(input: {
  bookingDate: string;
  selections: { courtId: number; slotHours: number[] }[];
}): Promise<BookingDto[]> {
  return apiRequest('/api/bookings/batch', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchBookings(date?: string): Promise<BookingListItemDto[]> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest(`/api/bookings${query}`);
}

export function updateBookingStatus(
  bookingId: number,
  action: BookingAction,
): Promise<BookingDto> {
  return apiRequest(`/api/bookings/${bookingId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ action }),
  });
}
