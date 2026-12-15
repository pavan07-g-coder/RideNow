process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'unit_test_secret_ridenow';
process.env.PAYMENT_WEBHOOK_SECRET = 'unit_test_webhook_secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { createApp } = require('../server');
const { haversineDistanceKm } = require('../utils/helpers');
const { DEFAULT_PRICING_RULES, computeCategoryFare } = require('../services/fareService');
const { signPayload, verifySignature } = require('../services/paymentService');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('Fare engine computes accurate distance & category breakdown', () => {
  const km = haversineDistanceKm(12.9784, 77.6412, 12.9756, 77.6066);
  assert.ok(km > 3 && km < 8, `Expected 3-8 km, got ${km}`);

  const cabRule = DEFAULT_PRICING_RULES.find((r) => r.vehicleCategory === 'cab');
  const fare = computeCategoryFare(cabRule, km, 20);
  assert.equal(fare.baseFare, 50);
  assert.equal(fare.perKmRate, 18);
  assert.equal(fare.discountAmount, 20);
  assert.ok(fare.totalFare >= cabRule.minimumFare);
  assert.ok(fare.driverEarnings > 0 && fare.driverEarnings <= fare.totalFare);
});

test('HMAC payment signature verification rejects tampered signatures', () => {
  const orderId = 'order_12345';
  const paymentId = 'pay_67890';
  const validSig = signPayload(`${orderId}|${paymentId}`);
  assert.equal(verifySignature(orderId, paymentId, validSig), true);
  assert.equal(verifySignature(orderId, paymentId, 'tampered_signature'), false);
  assert.equal(verifySignature(orderId, 'pay_other', validSig), false);
});

test('API health, validation, 404, and RBAC auth rejection work without DB leak', async () => {
  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.service, 'RideNow API');

  const protectedPaths = [
    '/admin/dashboard',
    '/riders/bookings',
    '/drivers/profile',
    '/operators/dashboard',
  ];
  for (const p of protectedPaths) {
    const res = await fetch(`${baseUrl}${p}`);
    assert.equal(res.status, 401, `Expected 401 on ${p}`);
  }

  const badReg = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'A', email: 'not-an-email', mobile: '12', password: '123' }),
  });
  assert.equal(badReg.status, 400);

  const missing = await fetch(`${baseUrl}/does-not-exist`);
  assert.equal(missing.status, 404);
});
