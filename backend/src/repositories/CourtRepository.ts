import pg from 'pg';
import { Court, CourtStatus } from '../domain/entities/Court.js';
import { CourtCluster } from '../domain/entities/CourtCluster.js';
import { ConflictError, NotFoundError } from '../domain/errors/DomainError.js';
import { BaseRepository } from './BaseRepository.js';

interface ClusterRow {
  id: number;
  name: string;
  address: string;
  description: string;
}

interface CourtJoinedRow {
  id: number;
  cluster_id: number;
  cluster_name: string;
  cluster_address: string;
  cluster_description: string;
  name: string;
  location_detail: string;
  price_per_hour: number;
  slot_prices: Record<string, number> | null;
  status: CourtStatus;
}

interface BookedHoursRow {
  court_id: number;
  booked_hours: number[];
}

/**
 * Repository thao tác dữ liệu PostgreSQL cho bảng `court_clusters` (Điểm sân),
 * bảng `courts` (Sân cầu lông) và thống kê khung giờ đã đặt từ `booking_slots`.
 */
export class CourtRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  private static readonly COURT_JOIN_SELECT = `
    SELECT
      c.id,
      c.cluster_id,
      cc.name AS cluster_name,
      cc.address AS cluster_address,
      cc.description AS cluster_description,
      c.name,
      c.location_detail,
      c.price_per_hour,
      c.slot_prices,
      c.status
    FROM courts c
    JOIN court_clusters cc ON cc.id = c.cluster_id
  `;

  /**
   * Khởi tạo CourtRepository với PostgreSQL Connection Pool.
   */
  public constructor(pool: pg.Pool) {
    super(pool);
  }

  /**
   * Lấy toàn bộ danh sách Điểm sân sắp xếp tăng dần theo ID.
   */
  public async findAllClusters(): Promise<CourtCluster[]> {
    const result = await this.pool.query<ClusterRow>(
      `SELECT id, name, address, description
       FROM court_clusters
       ORDER BY id ASC`,
    );
    return result.rows.map((row) => this.mapRowToCluster(row));
  }

  /**
   * Tìm Điểm sân theo mã ID; trả về `null` nếu không tồn tại.
   */
  public async findClusterById(id: number): Promise<CourtCluster | null> {
    const result = await this.pool.query<ClusterRow>(
      `SELECT id, name, address, description
       FROM court_clusters
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? this.mapRowToCluster(row) : null;
  }

  /**
   * Thêm mới một Điểm sân vào CSDL (bắt lỗi trùng tên `23505` thành `ConflictError`).
   */
  public async createCluster(draft: CourtCluster): Promise<CourtCluster> {
    try {
      const result = await this.pool.query<ClusterRow>(
        `INSERT INTO court_clusters (name, address, description)
         VALUES ($1, $2, $3)
         RETURNING id, name, address, description`,
        [draft.name, draft.address, draft.description],
      );
      return this.mapRowToCluster(result.rows[0]);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === CourtRepository.PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictError(`Điểm sân "${draft.name}" đã tồn tại.`);
      }
      throw error;
    }
  }

  /**
   * Cập nhật thông tin Điểm sân theo ID.
   */
  public async updateCluster(draft: CourtCluster): Promise<CourtCluster> {
    try {
      const result = await this.pool.query<ClusterRow>(
        `UPDATE court_clusters
         SET name = $1, address = $2, description = $3
         WHERE id = $4
         RETURNING id, name, address, description`,
        [draft.name, draft.address, draft.description, draft.id],
      );
      if (result.rowCount === 0) {
        throw new NotFoundError(`Không tìm thấy điểm sân #${draft.id}.`);
      }
      return this.mapRowToCluster(result.rows[0]);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === CourtRepository.PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictError(`Tên điểm sân "${draft.name}" đã được sử dụng.`);
      }
      throw error;
    }
  }

  /**
   * Xóa Điểm sân nếu không còn Sân nào trực thuộc (`ON DELETE RESTRICT`).
   * Bọc trong transaction và bắt mã lỗi FK `23503` đề phòng chèn sân đồng thời.
   */
  public async deleteCluster(id: number): Promise<void> {
    try {
      await this.withTransaction(async (client) => {
        const courtsCountRes = await client.query<{ count: string }>(
          'SELECT COUNT(*)::text AS count FROM courts WHERE cluster_id = $1',
          [id],
        );
        const count = Number(courtsCountRes.rows[0]?.count ?? 0);
        if (count > 0) {
          throw new ConflictError(
            `Không thể xóa điểm sân này vì vẫn còn ${count} sân trực thuộc. Vui lòng chuyển hoặc xóa các sân trước.`,
          );
        }
        const result = await client.query(
          'DELETE FROM court_clusters WHERE id = $1',
          [id],
        );
        if (result.rowCount === 0) {
          throw new NotFoundError(`Không tìm thấy điểm sân #${id}.`);
        }
      });
    } catch (error) {
      if (error instanceof pg.DatabaseError && error.code === '23503') {
        throw new ConflictError(
          'Không thể xóa điểm sân này vì vẫn còn sân trực thuộc.',
        );
      }
      throw error;
    }
  }

  /**
   * Lấy toàn bộ danh sách Sân cầu lông kèm thông tin Điểm sân chủ quản.
   */
  public async findAll(): Promise<Court[]> {
    const result = await this.pool.query<CourtJoinedRow>(
      `${CourtRepository.COURT_JOIN_SELECT}
       ORDER BY cc.id ASC, c.id ASC`,
    );
    return result.rows.map((row) => this.mapRowToEntity(row));
  }

  /**
   * Tìm một Sân theo mã ID; trả về `null` nếu không tồn tại.
   */
  public async findById(id: number): Promise<Court | null> {
    const result = await this.pool.query<CourtJoinedRow>(
      `${CourtRepository.COURT_JOIN_SELECT}
       WHERE c.id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
  }

  /**
   * Thống kê các khung giờ đang có hiệu lực (`is_active = true`) theo từng sân trong ngày `date`.
   */
  public async findBookedHoursByDate(
    date: string,
  ): Promise<Map<number, number[]>> {
    const result = await this.pool.query<BookedHoursRow>(
      `SELECT court_id, ARRAY_AGG(slot_hour ORDER BY slot_hour ASC) AS booked_hours
       FROM booking_slots
       WHERE booking_date = $1 AND is_active = true
       GROUP BY court_id`,
      [date],
    );

    const map = new Map<number, number[]>();
    for (const row of result.rows) {
      map.set(
        row.court_id,
        row.booked_hours.map((hour) => Number(hour)),
      );
    }
    return map;
  }

  /**
   * Tạo Sân mới thuộc về một Điểm sân hợp lệ trong Transaction.
   */
  public async create(draft: Court): Promise<Court> {
    return this.withTransaction(async (client) => {
      const clusterRes = await client.query<ClusterRow>(
        'SELECT id, name, address, description FROM court_clusters WHERE id = $1',
        [draft.clusterId],
      );
      const cluster = clusterRes.rows[0];
      if (!cluster) {
        throw new NotFoundError(
          `Không tìm thấy điểm sân #${draft.clusterId}.`,
        );
      }

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO courts (cluster_id, name, location_detail, price_per_hour, slot_prices, status)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING id`,
        [
          draft.clusterId,
          draft.name,
          draft.locationDetail,
          draft.pricePerHour,
          JSON.stringify(draft.slotPrices),
          draft.status,
        ],
      );

      return new Court({
        id: inserted.rows[0].id,
        clusterId: cluster.id,
        clusterName: cluster.name,
        clusterAddress: cluster.address,
        clusterDescription: cluster.description,
        name: draft.name,
        locationDetail: draft.locationDetail,
        pricePerHour: draft.pricePerHour,
        slotPrices: draft.slotPrices,
        status: draft.status,
      });
    });
  }

  /**
   * Cập nhật thông tin Sân trong Transaction với khóa dòng `FOR UPDATE`.
   * Ngăn chuyển sang trạng thái `MAINTENANCE` nếu còn đơn `PENDING`/`CONFIRMED` chưa kết thúc.
   */
  public async update(draft: Court): Promise<Court> {
    return this.withTransaction(async (client) => {
      const existing = await client.query<{ id: number }>(
        `SELECT id FROM courts WHERE id = $1 FOR UPDATE`,
        [draft.id],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError(`Không tìm thấy sân với mã #${draft.id}.`);
      }

      const clusterRes = await client.query<ClusterRow>(
        'SELECT id, name, address, description FROM court_clusters WHERE id = $1',
        [draft.clusterId],
      );
      const cluster = clusterRes.rows[0];
      if (!cluster) {
        throw new NotFoundError(
          `Không tìm thấy điểm sân #${draft.clusterId}.`,
        );
      }

      if (draft.status === 'MAINTENANCE') {
        const unfinishedBookings = await client.query(
          `SELECT 1
           FROM booking_slots bs
           JOIN bookings b ON b.id = bs.booking_id
           WHERE bs.court_id = $1
             AND bs.is_active = true
             AND b.status IN ('PENDING', 'CONFIRMED')
             AND (bs.booking_date + make_interval(hours => bs.slot_hour + 1))
                 > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')
           LIMIT 1`,
          [draft.id],
        );

        if ((unfinishedBookings.rowCount ?? 0) > 0) {
          throw new ConflictError(
            'Không thể chuyển sân sang bảo trì khi còn đơn đặt chưa kết thúc.',
          );
        }
      }

      await client.query(
        `UPDATE courts
         SET cluster_id = $1,
             name = $2,
             location_detail = $3,
             price_per_hour = $4,
             slot_prices = $5::jsonb,
             status = $6
         WHERE id = $7`,
        [
          draft.clusterId,
          draft.name,
          draft.locationDetail,
          draft.pricePerHour,
          JSON.stringify(draft.slotPrices),
          draft.status,
          draft.id,
        ],
      );

      return new Court({
        id: draft.id,
        clusterId: cluster.id,
        clusterName: cluster.name,
        clusterAddress: cluster.address,
        clusterDescription: cluster.description,
        name: draft.name,
        locationDetail: draft.locationDetail,
        pricePerHour: draft.pricePerHour,
        slotPrices: draft.slotPrices,
        status: draft.status,
      });
    });
  }

  /**
   * Ánh xạ bản ghi `court_clusters` sang thực thể `CourtCluster`.
   */
  private mapRowToCluster(row: ClusterRow): CourtCluster {
    return new CourtCluster({
      id: row.id,
      name: row.name,
      address: row.address,
      description: row.description,
    });
  }

  /**
   * Ánh xạ bản ghi JOIN `courts` + `court_clusters` sang thực thể `Court`.
   */
  private mapRowToEntity(row: CourtJoinedRow): Court {
    return new Court({
      id: row.id,
      clusterId: row.cluster_id,
      clusterName: row.cluster_name,
      clusterAddress: row.cluster_address,
      clusterDescription: row.cluster_description,
      name: row.name,
      locationDetail: row.location_detail,
      pricePerHour: row.price_per_hour,
      slotPrices: row.slot_prices,
      status: row.status,
    });
  }
}
