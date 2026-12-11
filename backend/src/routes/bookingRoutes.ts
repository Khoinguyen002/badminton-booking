import { Hono, MiddlewareHandler } from 'hono';
import { BookingController } from '../controllers/BookingController.js';
import { AppEnv } from '../types/hono.js';

/** Khai báo nhóm route đặt sân và quản lý đơn `/api/bookings/*` (tất cả yêu cầu đăng nhập JWT). */
export function createBookingRoutes(
  bookingController: BookingController,
  authMiddleware: MiddlewareHandler<AppEnv>,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  router.use('*', authMiddleware);
  router.get('/', bookingController.listBookings);
  router.post('/', bookingController.createBooking);
  router.post('/batch', bookingController.createBatchBookings);
  router.patch('/:id/status', bookingController.changeStatus);
  return router;
}
