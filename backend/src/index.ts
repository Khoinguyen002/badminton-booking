import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ContentfulStatusCode } from 'hono/utils/http-status';
import { CourtController } from './controllers/CourtController.js';
import { createDbPool } from './db/pool.js';
import { DomainError } from './domain/errors/DomainError.js';
import { CourtRepository } from './repositories/CourtRepository.js';
import { createCourtRoutes } from './routes/courtRoutes.js';
import { CourtService } from './services/CourtService.js';

// Khởi tạo tường minh các lớp theo đúng luồng phụ thuộc (Manual Dependency Injection)
const dbPool = createDbPool();
const courtRepository = new CourtRepository(dbPool);
const courtService = new CourtService(courtRepository);
const courtController = new CourtController(courtService);

const app = new Hono();

app.use('/api/*', cors());

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'badminton-booking-backend',
    timestamp: new Date().toISOString(),
  });
});

app.route('/api/courts', createCourtRoutes(courtController));

app.onError((err, c) => {
  if (err instanceof DomainError) {
    return c.json(
      { error: err.name, message: err.message },
      err.statusCode as ContentfulStatusCode,
    );
  }

  console.error('[UnhandledError]', err);
  return c.json(
    { error: 'InternalServerError', message: 'Đã xảy ra lỗi hệ thống.' },
    500,
  );
});

const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Backend listening on http://localhost:${info.port}`);
});
