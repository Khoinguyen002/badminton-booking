# Hệ thống đặt lịch sân cầu lông theo khung giờ

Đồ án môn học **Kỹ thuật Lập trình Hướng đối tượng (OOP)**.

## Công nghệ sử dụng
- **Frontend:** React + Vite (TypeScript)
- **Backend:** Hono trên Node.js (TypeScript — kiến trúc phân tầng OOP, dùng `pg` thuần)
- **CSDL:** PostgreSQL 16 (4 bảng: `users`, `courts`, `bookings`, `booking_slots`)

## Cấu trúc thư mục

```text
badminton-booking/
├── docker-compose.yml              # PostgreSQL 16 local + tự chạy schema.sql lần đầu
├── backend/
│   └── src/
│       ├── db/
│       │   ├── pool.ts             # Kết nối PostgreSQL
│       │   └── schema.sql          # 4 bảng + Partial Unique Index chống trùng lịch
│       ├── domain/
│       │   ├── entities/           # User (abstract) -> Customer/Admin, Court, Booking
│       │   ├── states/             # BookingState (State Pattern vòng đời đơn)
│       │   └── errors/             # DomainError (abstract) -> các lớp lỗi HTTP tương ứng
│       ├── repositories/           # BaseRepository + User/Court/BookingRepository
│       ├── services/               # Tầng điều phối nghiệp vụ
│       ├── controllers/            # Nhận/trả HTTP JSON
│       ├── routes/                 # Định tuyến Hono mỏng
│       └── index.ts                # Điểm khởi tạo tường minh bằng từ khóa new
└── frontend/
    └── src/                        # Giao diện React tối giản (4 tab cốt lõi)
```

## Ánh xạ 4 tính chất OOP trong Backend
1. **Đóng gói (Encapsulation):** `Court` và `Booking` giữ dữ liệu và kiểm tra tính hợp lệ bên trong constructor / phương thức nghiệp vụ (`assertBookable()`, `confirm()`, `cancel()`).
2. **Trừu tượng (Abstraction):** Các lớp `abstract` gồm `User`, `BookingState`, `DomainError`, `BaseRepository`.
3. **Kế thừa (Inheritance):**
   - `Customer`, `Admin` kế thừa `User`.
   - `PendingState`, `ConfirmedState`, `CompletedState`, `CancelledState` kế thừa `BookingState`.
   - `CourtRepository`, `UserRepository`, `BookingRepository` kế thừa `BaseRepository`.
4. **Đa hình (Polymorphism):**
   - Phân quyền hủy đơn qua `user.assertCanCancelBooking(booking, now)` (không dùng `if (role === 'ADMIN')` ở Service).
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
