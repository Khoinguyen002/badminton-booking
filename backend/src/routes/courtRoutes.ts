import { Hono } from 'hono';
import { CourtController } from '../controllers/CourtController.js';

export function createCourtRoutes(courtController: CourtController): Hono {
  const router = new Hono();
  router.get('/', courtController.listCourts);
  return router;
}
