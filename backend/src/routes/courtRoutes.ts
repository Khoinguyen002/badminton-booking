import { Hono, MiddlewareHandler } from 'hono';
import { CourtController } from '../controllers/CourtController.js';
import { AppEnv } from '../types/hono.js';

/** Khai báo nhóm route quản lý Điểm sân, Sân và tra cứu lịch `/api/courts/*`. */
export function createCourtRoutes(
  courtController: CourtController,
  authMiddleware: MiddlewareHandler<AppEnv>,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  router.get('/clusters', courtController.listClusters);
  router.post('/clusters', authMiddleware, courtController.createCluster);
  router.put('/clusters/:id', authMiddleware, courtController.updateCluster);
  router.delete('/clusters/:id', authMiddleware, courtController.deleteCluster);
  router.get('/', courtController.listCourts);
  router.get('/availability', courtController.getAvailability);
  router.post('/', authMiddleware, courtController.createCourt);
  router.put('/:id', authMiddleware, courtController.updateCourt);
  return router;
}
