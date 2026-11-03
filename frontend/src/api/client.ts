export type UserRole = 'CUSTOMER' | 'ADMIN';
export type CourtStatus = 'ACTIVE' | 'MAINTENANCE';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type BookingAction = 'CONFIRM' | 'COMPLETE' | 'CANCEL';

export interface UserDto {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface CourtDto {
  id: number;
  name: string;
  pricePerHour: number;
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
  courtName: string;
  customerName: string;
  customerEmail: string;
  createdAt: string;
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

export function fetchCourts(): Promise<CourtDto[]> {
  return apiRequest('/api/courts');
}

export function fetchAvailability(date: string): Promise<CourtAvailabilityDto[]> {
  return apiRequest(`/api/courts/availability?date=${encodeURIComponent(date)}`);
}

export function createCourt(input: {
  name: string;
  pricePerHour: number;
  status: CourtStatus;
}): Promise<CourtDto> {
  return apiRequest('/api/courts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCourt(
  id: number,
  input: { name: string; pricePerHour: number; status: CourtStatus },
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
