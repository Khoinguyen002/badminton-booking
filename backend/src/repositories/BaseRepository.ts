import pg from 'pg';

/**
 * Lớp trừu tượng cơ sở cho toàn bộ tầng Repository.
 * Đóng gói Connection Pool PostgreSQL và cung cấp helper `withTransaction`
 * đảm bảo ngữ nghĩa ACID (`BEGIN` / `COMMIT` / `ROLLBACK` + giải phóng kết nối).
 */
export abstract class BaseRepository {
  protected readonly pool: pg.Pool;

  /**
   * Khởi tạo Repository với Connection Pool dùng chung.
   */
  protected constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  /**
   * Thực thi khối công việc bên trong một Database Transaction.
   * Tự động COMMIT khi thành công, ROLLBACK khi phát sinh ngoại lệ và luôn release client.
   */
  protected async withTransaction<T>(
    work: (client: pg.PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
