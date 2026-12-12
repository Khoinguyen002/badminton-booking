import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Booking } from '../src/domain/entities/Booking.js';
import { Court } from '../src/domain/entities/Court.js';
import { CourtCluster } from '../src/domain/entities/CourtCluster.js';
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
import {
  assertSafeString,
  INT4_MAX,
  parsePositiveInt,
} from '../src/utils/validation.js';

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

describe('CourtCluster Entity (Điểm sân)', () => {
  it('khởi tạo hợp lệ, chuẩn hóa khoảng trắng và xuất toJSON()', () => {
    const cluster = new CourtCluster({
      id: 1,
      name: '  Điểm Sân Phú Thọ  ',
      address: '  219 Lý Thường Kiệt, Quận 11  ',
      description: '  Sân thi đấu trần cao 11m  ',
    });
    assert.deepEqual(cluster.toJSON(), {
      id: 1,
      name: 'Điểm Sân Phú Thọ',
      address: '219 Lý Thường Kiệt, Quận 11',
      description: 'Sân thi đấu trần cao 11m',
    });
  });

  it('từ chối tên rỗng, mô tả vượt 500 ký tự hoặc chuỗi chứa null-byte', () => {
    assert.throws(
      () =>
        new CourtCluster({
          id: 1,
          name: '   ',
          address: '219 Lý Thường Kiệt',
        }),
      ValidationError,
    );
    assert.throws(
      () =>
        new CourtCluster({
          id: 1,
          name: 'Điểm Sân A',
          address: '219 Lý Thường Kiệt',
          description: 'a'.repeat(501),
        }),
      ValidationError,
    );
    assert.throws(
      () =>
        new CourtCluster({
          id: 1,
          name: 'Điểm Sân A',
          address: '219 Lý Thường Kiệt',
          description: 'Khu vực\0A',
        }),
      ValidationError,
    );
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

  it('từ chối tính tiền khi chọn khung giờ bị khóa (giá = 0), rỗng hoặc locationDetail chứa null-byte', () => {
    assert.throws(() => sampleCourt.getPriceForHour(12), ValidationError);
    assert.throws(() => sampleCourt.calculateTotalForHours([6, 12]), ValidationError);
    assert.throws(() => sampleCourt.calculateTotalForHours([]), ValidationError);
    assert.throws(
      () =>
        new Court({
          id: 2,
          clusterId: 1,
          name: 'Sân 2',
          locationDetail: 'Khu\0A',
          pricePerHour: 80000,
          status: 'ACTIVE',
        }),
      ValidationError,
    );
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

describe('Booking Entity (Kiểm tra ngày lịch, khung giờ biên & ủy quyền BookingState)', () => {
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

  it('ủy quyền chuyển trạng thái confirm(), complete(), cancel() qua BookingState', () => {
    const booking = new Booking({
      id: 99,
      userId: 10,
      courtId: 1,
      bookingDate: '2027-05-10',
      slotHours: [18],
      totalPrice: 110000,
      status: 'PENDING',
    });

    assert.throws(() => booking.complete(), ValidationError);
    booking.confirm();
    assert.equal(booking.status, 'CONFIRMED');
    booking.complete();
    assert.equal(booking.status, 'COMPLETED');
    assert.throws(() => booking.cancel(), ValidationError);

    const bookingToCancel = new Booking({
      id: 100,
      userId: 10,
      courtId: 1,
      bookingDate: '2027-05-10',
      slotHours: [19],
      totalPrice: 110000,
      status: 'PENDING',
    });
    bookingToCancel.cancel();
    assert.equal(bookingToCancel.status, 'CANCELLED');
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

  it('phân tách đúng quyền tạo đơn, quản trị sân & hoàn thành đơn giữa Customer và Admin', () => {
    assert.ok(customer instanceof Customer);
    assert.ok(admin instanceof Admin);
    assert.equal(customer.canManageAllBookings(), false);
    assert.equal(admin.canManageAllBookings(), true);

    assert.doesNotThrow(() => customer.assertCanCreateBooking());
    assert.throws(() => customer.assertCanManageCourts(), ForbiddenError);
    assert.throws(() => customer.assertCanConfirmBooking(), ForbiddenError);
    assert.throws(() => customer.assertCanCompleteBooking(), ForbiddenError);

    assert.doesNotThrow(() => admin.assertCanManageCourts());
    assert.doesNotThrow(() => admin.assertCanConfirmBooking());
    assert.doesNotThrow(() => admin.assertCanCompleteBooking());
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

describe('Security & Validation Utils', () => {
  it('băm và xác minh mật khẩu scrypt + kiểm tra độ dài tối thiểu 6 ký tự', async () => {
    const hasher = new PasswordHasher();
    const hashed = await hasher.hash('secret123');
    assert.equal(await hasher.verify('secret123', hashed), true);
    assert.equal(await hasher.verify('wrongpass', hashed), false);
    await assert.rejects(() => hasher.hash('12345'), ValidationError);
  });

  it('ký JWT HS256, từ chối token bị giả mạo và token đã hết hạn', async () => {
    const jwt = new JwtTokenService('test-secret-key');
    const token = await jwt.signToken({ userId: 42, role: 'CUSTOMER' });
    const claims = await jwt.verifyToken(token);
    assert.deepEqual(claims, { userId: 42, role: 'CUSTOMER' });

    await assert.rejects(() => jwt.verifyToken(`${token}tampered`), UnauthorizedError);

    const expiredJwt = new JwtTokenService('test-secret-key', -10);
    const expiredToken = await expiredJwt.signToken({
      userId: 42,
      role: 'CUSTOMER',
    });
    await assert.rejects(() => jwt.verifyToken(expiredToken), UnauthorizedError);
  });

  it('parsePositiveInt & assertSafeString từ chối giá trị 0, số âm, vượt INT4_MAX, boolean và null-byte', () => {
    assert.equal(parsePositiveInt('42', 'ID'), 42);
    assert.equal(parsePositiveInt(INT4_MAX, 'ID'), INT4_MAX);

    assert.throws(() => parsePositiveInt(0, 'ID'), ValidationError);
    assert.throws(() => parsePositiveInt(-5, 'ID'), ValidationError);
    assert.throws(() => parsePositiveInt(1.5, 'ID'), ValidationError);
    assert.throws(() => parsePositiveInt(true, 'ID'), ValidationError);
    assert.throws(() => parsePositiveInt(INT4_MAX + 1, 'ID'), ValidationError);

    assert.equal(assertSafeString('Sân 1', 'Tên'), 'Sân 1');
    assert.throws(() => assertSafeString('abc\0def', 'Tên'), ValidationError);
    assert.throws(() => assertSafeString(123, 'Tên'), ValidationError);
  });
});
