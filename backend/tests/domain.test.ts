import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Booking } from '../src/domain/entities/Booking.js';
import { Court } from '../src/domain/entities/Court.js';
import { Admin, Customer, UserFactory } from '../src/domain/entities/User.js';
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../src/domain/errors/DomainError.js';
import {
  BookingStateFactory,
  CancelledState,
  CompletedState,
  ConfirmedState,
  PendingState,
} from '../src/domain/states/BookingState.js';
import { JwtTokenService } from '../src/utils/JwtTokenService.js';
import { PasswordHasher } from '../src/utils/PasswordHasher.js';

describe('BookingState (State Pattern)', () => {
  it('cho phép các chuyển đổi trạng thái hợp lệ: PENDING -> CONFIRMED -> COMPLETED và hủy trước khi hoàn thành', () => {
    const pending = BookingStateFactory.fromStatus('PENDING');
    assert.ok(pending instanceof PendingState);

    const confirmed = pending.confirm();
    assert.ok(confirmed instanceof ConfirmedState);
    assert.equal(confirmed.status, 'CONFIRMED');

    const completed = confirmed.complete();
    assert.ok(completed instanceof CompletedState);
    assert.equal(completed.status, 'COMPLETED');

    const cancelledFromPending = new PendingState().cancel();
    assert.ok(cancelledFromPending instanceof CancelledState);

    const cancelledFromConfirmed = new ConfirmedState().cancel();
    assert.ok(cancelledFromConfirmed instanceof CancelledState);
  });

  it('từ chối mọi chuyển đổi trạng thái không hợp lệ bằng ValidationError', () => {
    assert.throws(() => new PendingState().complete(), ValidationError);
    assert.throws(() => new ConfirmedState().confirm(), ValidationError);

    const completed = new CompletedState();
    assert.throws(() => completed.confirm(), ValidationError);
    assert.throws(() => completed.complete(), ValidationError);
    assert.throws(() => completed.cancel(), ValidationError);

    const cancelled = new CancelledState();
    assert.throws(() => cancelled.confirm(), ValidationError);
    assert.throws(() => cancelled.complete(), ValidationError);
    assert.throws(() => cancelled.cancel(), ValidationError);
  });
});

describe('Court Entity (Đóng gói bảng giá 16 khung giờ & trạng thái sân)', () => {
  const sampleCourt = new Court({
    id: 1,
    clusterId: 1,
    name: 'Sân 1',
    pricePerHour: 80000,
    slotPrices: {
      6: 60000,
      10: 80000,
      12: 0, // Khung giờ bị khóa
      18: 110000,
      21: 110000,
    },
    status: 'ACTIVE',
  });

  it('tính chính xác tổng tiền theo giá động từng khung giờ (bao gồm giờ biên 06h và 21h)', () => {
    assert.equal(sampleCourt.calculateTotalForHours([6, 10, 18, 21]), 360000);
    assert.equal(sampleCourt.getPriceForHour(6), 60000);
    assert.equal(sampleCourt.getPriceForHour(21), 110000);
  });

  it('từ chối tính tiền khi chọn khung giờ bị khóa (giá = 0) hoặc danh sách giờ rỗng', () => {
    assert.throws(() => sampleCourt.getPriceForHour(12), ValidationError);
    assert.throws(() => sampleCourt.calculateTotalForHours([6, 12]), ValidationError);
    assert.throws(() => sampleCourt.calculateTotalForHours([]), ValidationError);
  });

  it('kiểm tra trạng thái sân ACTIVE / MAINTENANCE qua assertBookable()', () => {
    assert.doesNotThrow(() => sampleCourt.assertBookable());

    const maintenanceCourt = new Court({
      id: 2,
      clusterId: 1,
      name: 'Sân Bảo Trì',
      pricePerHour: 80000,
      status: 'MAINTENANCE',
    });
    assert.throws(() => maintenanceCourt.assertBookable(), ValidationError);
  });
});

describe('Booking Entity (Kiểm tra ngày lịch, khung giờ biên & múi giờ UTC+7)', () => {
  it('chấp nhận năm nhuận hợp lệ (2028-02-29) và từ chối ngày không tồn tại (2026-02-29)', () => {
    const leapBooking = new Booking({
      id: 1,
      userId: 10,
      courtId: 1,
      bookingDate: '2028-02-29',
      slotHours: [6, 21],
      totalPrice: 170000,
      status: 'PENDING',
    });
    assert.deepEqual(leapBooking.slotHours, [6, 21]);

    assert.throws(
      () =>
        new Booking({
          id: 2,
          userId: 10,
          courtId: 1,
          bookingDate: '2026-02-29',
          slotHours: [8],
          totalPrice: 80000,
          status: 'PENDING',
        }),
      ValidationError,
    );
  });

  it('từ chối khung giờ ngoài [6..21] hoặc bị trùng lặp trong cùng đơn', () => {
    assert.throws(
      () =>
        new Booking({
          id: 1,
          userId: 10,
          courtId: 1,
          bookingDate: '2027-01-15',
          slotHours: [5],
          totalPrice: 80000,
          status: 'PENDING',
        }),
      ValidationError,
    );

    assert.throws(
      () =>
        new Booking({
          id: 1,
          userId: 10,
          courtId: 1,
          bookingDate: '2027-01-15',
          slotHours: [22],
          totalPrice: 80000,
          status: 'PENDING',
        }),
      ValidationError,
    );

    assert.throws(
      () =>
        new Booking({
          id: 1,
          userId: 10,
          courtId: 1,
          bookingDate: '2027-01-15',
          slotHours: [18, 18],
          totalPrice: 160000,
          status: 'PENDING',
        }),
      ValidationError,
    );
  });

  it('kiểm tra biên thời gian tương lai theo múi giờ Việt Nam UTC+7', () => {
    const booking = new Booking({
      id: 1,
      userId: 10,
      courtId: 1,
      bookingDate: '2026-12-20',
      slotHours: [6, 7],
      totalPrice: 120000,
      status: 'PENDING',
    });

    assert.doesNotThrow(() =>
      booking.assertStartInFuture(new Date('2026-12-20T05:59:59+07:00')),
    );
    assert.throws(
      () => booking.assertStartInFuture(new Date('2026-12-20T06:00:00+07:00')),
      ValidationError,
    );
  });
});

describe('User Polymorphism (Customer & Admin)', () => {
  const customer = UserFactory.create({
    id: 10,
    fullName: 'Nguyễn Văn A',
    email: 'a@example.com',
    passwordHash: 'salt:hash',
    role: 'CUSTOMER',
  });
  const otherCustomer = UserFactory.create({
    id: 11,
    fullName: 'Trần Văn B',
    email: 'b@example.com',
    passwordHash: 'salt:hash',
    role: 'CUSTOMER',
  });
  const admin = UserFactory.create({
    id: 1,
    fullName: 'Quản lý sân',
    email: 'admin@badminton.local',
    passwordHash: 'salt:hash',
    role: 'ADMIN',
  });

  const booking = new Booking({
    id: 100,
    userId: 10,
    courtId: 1,
    bookingDate: '2026-12-20',
    slotHours: [18],
    totalPrice: 110000,
    status: 'CONFIRMED',
  });

  it('phân tách đúng quyền tạo đơn & quản trị sân giữa Customer và Admin', () => {
    assert.ok(customer instanceof Customer);
    assert.ok(admin instanceof Admin);

    assert.doesNotThrow(() => customer.assertCanCreateBooking());
    assert.throws(() => customer.assertCanManageCourts(), ForbiddenError);
    assert.throws(() => customer.assertCanConfirmBooking(), ForbiddenError);

    assert.doesNotThrow(() => admin.assertCanManageCourts());
    assert.doesNotThrow(() => admin.assertCanConfirmBooking());
    assert.throws(() => admin.assertCanCreateBooking(), ForbiddenError);
  });

  it('kiểm tra quyền hủy đơn đa hình: Customer chỉ hủy đơn của mình trước giờ chơi, Admin chủ động hủy', () => {
    const beforeStart = new Date('2026-12-20T17:59:00+07:00');
    const afterStart = new Date('2026-12-20T18:00:00+07:00');

    assert.doesNotThrow(() => customer.assertCanCancelBooking(booking, beforeStart));
    assert.throws(
      () => otherCustomer.assertCanCancelBooking(booking, beforeStart),
      ForbiddenError,
    );
    assert.throws(
      () => customer.assertCanCancelBooking(booking, afterStart),
      ValidationError,
    );
    assert.doesNotThrow(() => admin.assertCanCancelBooking(booking, afterStart));
  });
});

describe('Security Utils (PasswordHasher & JwtTokenService)', () => {
  it('băm và xác minh mật khẩu scrypt + JWT HS256 hoạt động đúng', async () => {
    const hasher = new PasswordHasher();
    const hashed = await hasher.hash('secret123');
    assert.equal(await hasher.verify('secret123', hashed), true);
    assert.equal(await hasher.verify('wrongpass', hashed), false);
    await assert.rejects(() => hasher.hash('12345'), ValidationError);

    const jwt = new JwtTokenService('test-secret-key');
    const token = await jwt.signToken({ userId: 42, role: 'CUSTOMER' });
    const claims = await jwt.verifyToken(token);
    assert.deepEqual(claims, { userId: 42, role: 'CUSTOMER' });

    await assert.rejects(() => jwt.verifyToken(`${token}tampered`), UnauthorizedError);
  });
});
