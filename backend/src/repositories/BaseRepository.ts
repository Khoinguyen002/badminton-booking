import pg from 'pg';

export abstract class BaseRepository {
  protected readonly pool: pg.Pool;

  protected constructor(pool: pg.Pool) {
    this.pool = pool;
  }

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
