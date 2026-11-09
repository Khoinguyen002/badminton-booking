-- Schema 5 bảng cho Hệ thống đặt lịch sân cầu lông theo điểm sân & khung giờ

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('CUSTOMER', 'ADMIN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bảng Điểm sân (lưu tên điểm sân, địa chỉ vị trí, mô tả tiện ích)
CREATE TABLE IF NOT EXISTS court_clusters (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  address VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Khởi tạo dữ liệu Điểm sân mẫu ban đầu
INSERT INTO court_clusters (name, address, description)
VALUES
  (
    'Điểm Sân Phú Thọ',
    '219 Lý Thường Kiệt, Phường 15, Quận 11, TP.HCM',
    'Điểm sân tiêu chuẩn thi đấu, trần cao 11m, có bãi đỗ ô tô và căn-tin'
  ),
  (
    'Điểm Sân Quận 7',
    '79 Nguyễn Thị Thập, Phường Tân Phú, Quận 7, TP.HCM',
    'Điểm sân thảm BWF cao cấp, hệ thống đèn LED chống chói và phòng chờ máy lạnh'
  )
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS courts (
  id SERIAL PRIMARY KEY,
  cluster_id INTEGER REFERENCES court_clusters(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  location_detail VARCHAR(150) NOT NULL DEFAULT '',
  price_per_hour INTEGER NOT NULL CHECK (price_per_hour > 0),
  slot_prices JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tương thích ngược cho CSDL đã tạo từ phiên bản cũ
ALTER TABLE courts
  ADD COLUMN IF NOT EXISTS cluster_id INTEGER REFERENCES court_clusters(id) ON DELETE RESTRICT;

ALTER TABLE courts
  ADD COLUMN IF NOT EXISTS location_detail VARCHAR(150) NOT NULL DEFAULT '';

ALTER TABLE courts
  ADD COLUMN IF NOT EXISTS slot_prices JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Chuyển đổi tên gọi Cụm Sân sang Điểm Sân cho dữ liệu cũ nếu có
UPDATE court_clusters
SET name = REPLACE(name, 'Cụm Sân', 'Điểm Sân'),
    description = REPLACE(description, 'Cụm sân', 'Điểm sân')
WHERE name LIKE '%Cụm Sân%' OR description LIKE '%Cụm sân%';

-- Đồng bộ dữ liệu cũ sang bảng court_clusters nếu cột cluster_id còn trống
UPDATE courts
SET cluster_id = CASE
  WHEN id <= 2 THEN (SELECT id FROM court_clusters WHERE name IN ('Điểm Sân Phú Thọ', 'Cụm Sân Phú Thọ') LIMIT 1)
  ELSE (SELECT id FROM court_clusters WHERE name IN ('Điểm Sân Quận 7', 'Cụm Sân Quận 7') LIMIT 1)
END
WHERE cluster_id IS NULL;

UPDATE courts
SET location_detail = CASE
  WHEN id = 1 THEN 'Khu A - Tầng trệt (Gần cổng chính)'
  WHEN id = 2 THEN 'Khu A - Tầng trệt (Cạnh quầy nước)'
  WHEN id = 3 THEN 'Khu VIP B - Trong nhà (Thảm Yonex)'
  ELSE 'Khu VIP B - Dãy giữa'
END
WHERE location_detail = '';

ALTER TABLE courts
  ALTER COLUMN cluster_id SET NOT NULL;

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

-- Dữ liệu sân mẫu ban đầu (gắn với bảng court_clusters + vị trí sân cụ thể + giá khung giờ)
INSERT INTO courts (cluster_id, name, location_detail, price_per_hour, slot_prices, status)
SELECT
  (SELECT id FROM court_clusters WHERE name = seed.cluster_name LIMIT 1),
  seed.name,
  seed.location_detail,
  seed.price_per_hour,
  seed.slot_prices::jsonb,
  seed.status
FROM (VALUES
  (
    'Điểm Sân Phú Thọ',
    'Sân 1',
    'Khu A - Tầng trệt (Gần cổng chính)',
    80000,
    '{"6":60000,"7":60000,"8":60000,"9":60000,"10":80000,"11":80000,"12":80000,"13":80000,"14":80000,"15":80000,"16":80000,"17":110000,"18":110000,"19":110000,"20":110000,"21":110000}',
    'ACTIVE'
  ),
  (
    'Điểm Sân Phú Thọ',
    'Sân 2',
    'Khu A - Tầng trệt (Cạnh quầy nước)',
    80000,
    '{"6":60000,"7":60000,"8":60000,"9":60000,"10":80000,"11":80000,"12":80000,"13":80000,"14":80000,"15":80000,"16":80000,"17":110000,"18":110000,"19":110000,"20":110000,"21":110000}',
    'ACTIVE'
  ),
  (
    'Điểm Sân Quận 7',
    'Sân VIP 1',
    'Khu VIP B - Trong nhà (Thảm Yonex)',
    100000,
    '{"6":80000,"7":80000,"8":80000,"9":80000,"10":100000,"11":100000,"12":100000,"13":100000,"14":100000,"15":100000,"16":100000,"17":135000,"18":135000,"19":135000,"20":135000,"21":135000}',
    'ACTIVE'
  ),
  (
    'Điểm Sân Quận 7',
    'Sân VIP 2',
    'Khu VIP B - Dãy giữa (Gần phòng chờ)',
    100000,
    '{"6":80000,"7":80000,"8":80000,"9":80000,"10":100000,"11":100000,"12":100000,"13":100000,"14":100000,"15":100000,"16":100000,"17":135000,"18":135000,"19":135000,"20":135000,"21":135000}',
    'ACTIVE'
  )
) AS seed(cluster_name, name, location_detail, price_per_hour, slot_prices, status)
WHERE NOT EXISTS (SELECT 1 FROM courts LIMIT 1);

-- Khôi phục giá base chuẩn nếu trước đó bị lưu số lẻ trung bình
UPDATE courts SET price_per_hour = 80000 WHERE price_per_hour = 84375;
UPDATE courts SET price_per_hour = 100000 WHERE price_per_hour IN (105625, 105938);
