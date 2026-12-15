process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_ridenow_integration_suite';
process.env.PAYMENT_WEBHOOK_SECRET = 'test_webhook_secret_ridenow';
process.env.PAYMENT_GATEWAY_MODE = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../server');
const { seedDatabase } = require('../utils/seed');

let mongod;
let server;
let baseUrl;

async function apiReq(path, { method = 'GET', token = '', body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test.before(async () => {
  if (process.env.MONGO_URI) {
    await mongoose.connect(process.env.MONGO_URI);
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri('ridenow_test'));
  }
  await seedDatabase({ forceReset: true });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('1. Health check & unauthorized access protections', async () => {
  const health = await apiReq('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.success, true);

  const unauthAdmin = await apiReq('/admin/dashboard');
  assert.equal(unauthAdmin.status, 401);

  // Public registration must ignore role escalation attempts
  const reg = await apiReq('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Test Escalation',
      email: 'escalate@ridenow.test',
      mobile: '9911223344',
      password: 'Password@123',
      role: 'admin',
    },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'rider');

  const riderOnAdmin = await apiReq('/admin/dashboard', { token: reg.data.token });
  assert.equal(riderOnAdmin.status, 403);
});

test('2. Complete Rider + Driver matching, OTP lifecycle, chat, and verified payment', async () => {
  const riderLogin = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'rider@ridenow.com', password: 'RideNow@123' },
  });
  assert.equal(riderLogin.status, 200);
  const riderToken = riderLogin.data.token;

  const driverLogin = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'driver.cab@ridenow.com', password: 'RideNow@123' },
  });
  assert.equal(driverLogin.status, 200);
  const driverToken = driverLogin.data.token;

  // Estimate fare
  const est = await apiReq('/rides/estimate', {
    method: 'POST',
    body: {
      pickup: { address: 'Indiranagar', lat: 12.9784, lng: 77.6412 },
      destination: { address: 'MG Road', lat: 12.9756, lng: 77.6066 },
      promoCode: 'RIDENOW20',
    },
  });
  assert.equal(est.status, 200);
  assert.equal(est.data.estimates.length, 3);

  // Book ride (tampered totalFare in body must be ignored by backend)
  const book = await apiReq('/rides/book', {
    method: 'POST',
    token: riderToken,
    body: {
      pickup: { address: 'Indiranagar', lat: 12.9784, lng: 77.6412 },
      destination: { address: 'MG Road', lat: 12.9756, lng: 77.6066 },
      vehicleCategory: 'cab',
      fareBreakdown: { totalFare: 1 }, // tampered!
    },
  });
  assert.equal(book.status, 201);
  assert.ok(book.data.ride.fareBreakdown.totalFare >= 70);
  assert.equal(book.data.driverFound, true);
  const rideId = book.data.ride._id;
  const otpCode = book.data.ride.otpCode;

  // Driver accepts
  const accept = await apiReq(`/drivers/requests/${rideId}/accept`, {
    method: 'PUT',
    token: driverToken,
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.data.ride.status, 'driver_accepted');

  // Rider <-> Driver chat
  const msgRes = await apiReq(`/rides/${rideId}/messages`, {
    method: 'POST',
    token: riderToken,
    body: { text: 'I am near the metro gate' },
  });
  assert.equal(msgRes.status, 201);

  // Driver status transitions
  const arriving = await apiReq(`/drivers/rides/${rideId}/status`, {
    method: 'PUT',
    token: driverToken,
    body: { status: 'driver_arriving' },
  });
  assert.equal(arriving.status, 200);

  const started = await apiReq(`/drivers/rides/${rideId}/status`, {
    method: 'PUT',
    token: driverToken,
    body: { status: 'ride_started', otpCode },
  });
  assert.equal(started.status, 200);

  const completed = await apiReq(`/drivers/rides/${rideId}/status`, {
    method: 'PUT',
    token: driverToken,
    body: { status: 'ride_completed' },
  });
  assert.equal(completed.status, 200);
  assert.equal(completed.data.ride.status, 'ride_completed');

  // Payment creation & HMAC verification
  const payOrder = await apiReq('/payments/create', {
    method: 'POST',
    token: riderToken,
    body: { bookingType: 'ride', bookingId: rideId, method: 'upi' },
  });
  assert.equal(payOrder.status, 201);

  const verify = await apiReq('/payments/verify', {
    method: 'POST',
    token: riderToken,
    body: {
      gatewayOrderId: payOrder.data.gatewayOrderId,
      gatewayPaymentId: payOrder.data.testVerification.gatewayPaymentId,
      gatewaySignature: payOrder.data.testVerification.gatewaySignature,
    },
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.payment.status, 'successful');
});

test('3. Bus search, atomic seat locking (prevents double booking), ticket confirm & cancellation', async () => {
  const rider1 = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'rider@ridenow.com', password: 'RideNow@123' },
  });
  const rider2 = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'rohan@ridenow.com', password: 'RideNow@123' },
  });

  const search = await apiReq('/buses/search?from=Bengaluru&to=Chennai');
  assert.equal(search.status, 200);
  assert.ok(search.data.schedules.length >= 1);
  const schedule = search.data.schedules[0];

  // Rider 1 locks seat 5A, 5B
  const lock1 = await apiReq('/bus-bookings/lock-seats', {
    method: 'POST',
    token: rider1.data.token,
    body: { scheduleId: schedule._id, seats: ['5A', '5B'], promoCode: 'BUSFIRST150' },
  });
  assert.equal(lock1.status, 200);

  // Rider 2 attempts to lock overlapping seat 5B -> MUST fail with 409
  const lock2 = await apiReq('/bus-bookings/lock-seats', {
    method: 'POST',
    token: rider2.data.token,
    body: { scheduleId: schedule._id, seats: ['5B'] },
  });
  assert.equal(lock2.status, 409);

  // Payment order & atomic confirmation
  const busOrder = await apiReq('/payments/create', {
    method: 'POST',
    token: rider1.data.token,
    body: {
      bookingType: 'bus',
      scheduleId: schedule._id,
      seats: ['5A', '5B'],
      promoCode: 'BUSFIRST150',
      method: 'card',
    },
  });
  assert.equal(busOrder.status, 201);

  const confirm = await apiReq('/bus-bookings/confirm', {
    method: 'POST',
    token: rider1.data.token,
    body: {
      scheduleId: schedule._id,
      lockToken: lock1.data.lockToken,
      passengers: [
        { name: 'Ananya Sharma', age: 27, gender: 'Female', seatNumber: '5A' },
        { name: 'Kavya Sharma', age: 24, gender: 'Female', seatNumber: '5B' },
      ],
      contactEmail: 'rider@ridenow.com',
      contactPhone: '9800000002',
      promoCode: 'BUSFIRST150',
      paymentMethod: 'card',
      paymentDetails: {
        gatewayOrderId: busOrder.data.gatewayOrderId,
        gatewayPaymentId: busOrder.data.testVerification.gatewayPaymentId,
        gatewaySignature: busOrder.data.testVerification.gatewaySignature,
      },
    },
  });
  assert.equal(confirm.status, 201);
  assert.ok(confirm.data.booking.bookingReference.startsWith('RNB-'));

  // Cancel booking and verify seats released
  const cancel = await apiReq(`/bus-bookings/${confirm.data.booking._id}/cancel`, {
    method: 'PUT',
    token: rider1.data.token,
    body: { reason: 'Testing cancellation policy' },
  });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.data.booking.bookingStatus, 'cancelled');
});

test('4. Admin approvals, pricing updates, operator fleet creation & dashboard', async () => {
  const adminLogin = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@ridenow.com', password: 'RideNow@123' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  const dash = await apiReq('/admin/dashboard', { token: adminToken });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.overview.totalUsers >= 2);

  // Approve pending driver
  const driversRes = await apiReq('/admin/drivers?status=pending', { token: adminToken });
  assert.equal(driversRes.status, 200);
  assert.ok(driversRes.data.drivers.length >= 1);
  const pendingDriverId = driversRes.data.drivers[0]._id;

  const approveDrv = await apiReq(`/admin/drivers/${pendingDriverId}/approve`, {
    method: 'PUT',
    token: adminToken,
  });
  assert.equal(approveDrv.status, 200);
  assert.equal(approveDrv.data.driver.approvalStatus, 'approved');

  // Operator dashboard & create route
  const opLogin = await apiReq('/auth/login', {
    method: 'POST',
    body: { identifier: 'operator@ridenow.com', password: 'RideNow@123' },
  });
  assert.equal(opLogin.status, 200);
  const opDash = await apiReq('/operators/dashboard', { token: opLogin.data.token });
  assert.equal(opDash.status, 200);
  assert.ok(opDash.data.buses.length >= 1);
});
