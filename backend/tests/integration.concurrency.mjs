import assert from 'node:assert/strict';

const BASE = process.env.API_BASE_URL || 'http://localhost:3000';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json };
}

async function pickOpenFutureDate(courtId, requiredSlots) {
  const baseDate = new Date(Date.UTC(2027, 2, 1));
  for (let offset = 0; offset < 120; offset++) {
    const candidate = new Date(baseDate.getTime() + offset * 86400_000)
      .toISOString()
      .slice(0, 10);
    const avail = await req(`/api/courts/availability?date=${candidate}`);
    if (avail.status !== 200) continue;
    const court = avail.body?.data?.find((c) => c.id === courtId);
    if (!court || court.status !== 'ACTIVE') continue;
    const isBusy = requiredSlots.some((h) => court.bookedHours.includes(h));
    if (!isBusy) return candidate;
  }
  throw new Error('Không tìm thấy ngày trống phù hợp trong phạm vi kiểm thử.');
}

async function main() {
  // 1. Healthcheck
  const health = await req('/api/health');
  assert.equal(health.status, 200);
  console.log(`1. GET /api/health -> HTTP ${health.status} (${health.body.data.status})`);

  // 2. Đăng ký tài khoản kiểm thử và đăng nhập Admin
  const custEmail = `e2e_test_${Date.now()}@example.com`;
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Phạm Hoàng Nam',
      email: custEmail,
      password: 'password123',
    }),
  });
  assert.equal(reg.status, 201);
  const custToken = reg.body.data.token;
  console.log(`2. POST /api/auth/register -> HTTP ${reg.status} (${custEmail})`);

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@badminton.local',
      password: process.env.ADMIN_PASSWORD || 'admin123',
    }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.data.token;
  console.log(`3. POST /api/auth/login (Admin) -> HTTP ${adminLogin.status}`);

  // 3. Kiểm thử đặt trùng lịch đồng thời: 10 request song song qua Promise.all
  const targetSlots = [18, 19];
  const targetDate = await pickOpenFutureDate(1, targetSlots);
  const t0 = performance.now();
  const responses = await Promise.all(
    Array.from({ length: 10 }, () =>
      req('/api/bookings/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${custToken}` },
        body: JSON.stringify({
          bookingDate: targetDate,
          selections: [{ courtId: 1, slotHours: targetSlots }],
        }),
      }),
    ),
  );
  const elapsedMs = (performance.now() - t0).toFixed(1);
  const created = responses.filter((r) => r.status === 201);
  const conflicts = responses.filter((r) => r.status === 409);
  assert.equal(created.length, 1, `Kỳ vọng đúng 1 đơn 201, nhận ${created.length}`);
  assert.equal(conflicts.length, 9, `Kỳ vọng đúng 9 lỗi 409, nhận ${conflicts.length}`);
  const wonBookingId = created[0].body.data[0].id;
  console.log(
    `4. Concurrency (10 parallel POST /api/bookings/batch trên ${targetDate} [18,19]): 201=${created.length}, 409=${conflicts.length} trong ${elapsedMs}ms (đơn #${wonBookingId})`,
  );

  // 4. Chặn chuyển MAINTENANCE khi còn đơn PENDING chưa kết thúc
  const maintRes = await req('/api/courts/1', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      clusterId: 1,
      name: 'Sân 1',
      locationDetail: 'Khu A - Tầng trệt (Gần cổng chính)',
      pricePerHour: 80000,
      status: 'MAINTENANCE',
    }),
  });
  assert.equal(maintRes.status, 409);
  console.log(`5. PUT /api/courts/1 MAINTENANCE (khi còn đơn) -> HTTP ${maintRes.status}: ${maintRes.body.message}`);

  // 5. Kiểm tra validation ID ở deleteCluster & ON DELETE RESTRICT khi còn sân
  const badDel = await req('/api/courts/clusters/abc', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(badDel.status, 400);
  console.log(`6. DELETE /api/courts/clusters/abc -> HTTP ${badDel.status}: ${badDel.body.message}`);

  const restrictDel = await req('/api/courts/clusters/1', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(restrictDel.status, 409);
  console.log(`7. DELETE /api/courts/clusters/1 (còn sân trực thuộc) -> HTTP ${restrictDel.status}: ${restrictDel.body.message}`);

  // 6. Hủy đơn thắng cuộc để giải phóng Partial Unique Index rồi đặt lại
  const cancelRes = await req(`/api/bookings/${wonBookingId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ action: 'CANCEL' }),
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.data.status, 'CANCELLED');

  const rebookRes = await req('/api/bookings/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({
      bookingDate: targetDate,
      selections: [{ courtId: 1, slotHours: targetSlots }],
    }),
  });
  assert.equal(rebookRes.status, 201);
  const rebookId = rebookRes.body.data[0].id;
  console.log(`8. Hủy #${wonBookingId} & Đặt lại cùng khung giờ -> HTTP ${rebookRes.status} (đơn #${rebookId})`);

  // 7. Vòng đời State Pattern qua HTTP: CONFIRM -> COMPLETE -> từ chối CANCEL sau COMPLETE
  const confRes = await req(`/api/bookings/${rebookId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ action: 'CONFIRM' }),
  });
  assert.equal(confRes.status, 200);

  const compRes = await req(`/api/bookings/${rebookId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ action: 'COMPLETE' }),
  });
  assert.equal(compRes.status, 200);

  const invalidCancelAfterComp = await req(`/api/bookings/${rebookId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ action: 'CANCEL' }),
  });
  assert.equal(invalidCancelAfterComp.status, 400);
  console.log(`9. CONFIRM -> COMPLETE (#${rebookId}) -> CANCEL bị từ chối với HTTP ${invalidCancelAfterComp.status}: ${invalidCancelAfterComp.body.message}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
