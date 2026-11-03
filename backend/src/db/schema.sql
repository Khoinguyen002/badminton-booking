-- Schema 4 bảng cho Hệ thống đặt lịch sân cầu lông theo khung giờ

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('CUSTOMER', 'ADMIN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  price_per_hour INTEGER NOT NULL CHECK (price_per_hour > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  court_id INTEGER NOT NULL REFERENCES courts(id),
  booking_date DATE NOT NULL,
  total_price INTEGER NOT NULL CHECK (total_price >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tách từng khung giờ 1 tiếng (ví dụ slot_hour = 18 nghĩa là 18:00 - 19:00)
CREATE TABLE IF NOT EXISTS booking_slots (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  court_id INTEGER NOT NULL REFERENCES courts(id),
  booking_date DATE NOT NULL,
  slot_hour SMALLINT NOT NULL CHECK (slot_hour >= 6 AND slot_hour <= 21),
  slot_price INTEGER NOT NULL CHECK (slot_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- Chống đặt trùng sân cùng khung giờ ở tầng CSDL (chỉ khóa các slot còn hiệu lực)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_court_slot
  ON booking_slots (court_id, booking_date, slot_hour)
  WHERE is_active = true;

-- Dữ liệu sân mẫu ban đầu
INSERT INTO courts (name, price_per_hour, status)
SELECT * FROM (VALUES
  ('Sân 1', 80000, 'ACTIVE'),
  ('Sân 2', 80000, 'ACTIVE'),
  ('Sân 3', 100000, 'ACTIVE')
) AS seed(name, price_per_hour, status)
WHERE NOT EXISTS (SELECT 1 FROM courts LIMIT 1);
