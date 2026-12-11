# Hệ thống đặt lịch sân cầu lông theo khung giờ

Đồ án môn học **Kỹ thuật Lập trình Hướng đối tượng (OOP)**.

## Công nghệ sử dụng
- **Frontend:** React 19 + Vite (TypeScript)
- **Backend:** Hono trên Node.js (TypeScript — kiến trúc phân tầng OOP, dùng `pg` thuần)
- **CSDL:** PostgreSQL 16 (5 bảng: `users`, `court_clusters`, `courts`, `bookings`, `booking_slots`)

## Cấu trúc thư mục

```text
badminton-booking/
├── docker-compose.yml              # PostgreSQL 16 local + tự chạy schema.sql lần đầu
├── backend/
│   └── src/
│       ├── config/env.ts           # Nạp biến môi trường (PORT, DATABASE_URL, JWT_SECRET)
│       ├── db/
│       │   ├── pool.ts             # Kết nối PostgreSQL Pool (giữ nguyên chuỗi DATE)
│       │   ├── initDb.ts           # Khởi tạo schema & seed tài khoản Quản lý sân mẫu
│       │   └── schema.sql          # 5 bảng + Partial Unique Index chống trùng lịch
│       ├── domain/
│       │   ├── entities/           # User (abstract) -> Customer/Admin, CourtCluster, Court, Booking
│       │   ├── states/             # BookingState (State Pattern vòng đời đơn)
│       │   └── errors/             # DomainError (abstract) -> các lớp lỗi HTTP tương ứng
│       ├── middlewares/            # authMiddleware (xác thực Bearer JWT)
│       ├── repositories/           # BaseRepository + User/Court/BookingRepository
│       ├── services/               # Tầng điều phối nghiệp vụ (Auth/Court/BookingService)
│       ├── controllers/            # Nhận/trả HTTP JSON (Auth/Court/BookingController)
│       ├── routes/                 # Định tuyến Hono mỏng (/api/auth, /api/courts, /api/bookings)
│       ├── utils/                  # PasswordHasher (scrypt), JwtTokenService, validation
│       └── index.ts                # Điểm khởi tạo tường minh bằng từ khóa new (Manual DI)
└── frontend/
    └── src/
        ├── api/client.ts           # Wrapper gọi REST API Backend & helpers định dạng giá/ngày
        ├── components/             # ScheduleSection, MyBookingsSection, AdminSection, AuthSection, DatePicker, icons
        └── App.tsx                 # Khung điều hướng 4 tab cốt lõi theo vai trò
```

## Ánh xạ 4 tính chất OOP trong Backend
1. **Đóng gói (Encapsulation):** `CourtCluster`, `Court` và `Booking` giữ dữ liệu private/readonly và kiểm tra tính hợp lệ bên trong constructor / phương thức nghiệp vụ (`assertBookable()`, `getPriceForHour()`, `calculateTotalForHours()`, `confirm()`, `cancel()`).
2. **Trừu tượng (Abstraction):** Các lớp `abstract` gồm `User`, `BookingState`, `DomainError`, `BaseRepository`.
3. **Kế thừa (Inheritance):**
   - `Customer`, `Admin` kế thừa `User`.
   - `PendingState`, `ConfirmedState`, `CompletedState`, `CancelledState` kế thừa `BookingState`.
   - `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` kế thừa `DomainError`.
   - `UserRepository`, `CourtRepository`, `BookingRepository` kế thừa `BaseRepository`.
4. **Đa hình (Polymorphism):**
   - Phân quyền quản lý sân và đặt/duyệt/hủy đơn qua `user.assertCanManageCourts()`, `user.assertCanCreateBooking()`, `user.assertCanCancelBooking(booking, now)` (không dùng `if (role === 'ADMIN')` ở Service).
   - Chuyển trạng thái đơn qua `this.state.confirm()` / `cancel()` / `complete()`.
   - Xử lý lỗi tập trung qua `err instanceof DomainError` lấy `err.statusCode`.

## Hướng dẫn chạy local

```bash
# 1. Cài đặt dependencies
pnpm install

# 2. Khởi chạy PostgreSQL trên cổng 5434 (tự nạp schema.sql)
pnpm db:up

# 3. Chạy Backend (http://localhost:3000 — tự seed tài khoản Admin mẫu)
pnpm dev:backend

# 4. Mở terminal khác chạy Frontend (http://localhost:5173)
pnpm dev:frontend
```

> **Tài khoản Quản lý sân mặc định:** `admin@badminton.local` / `admin123`
