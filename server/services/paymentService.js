const crypto = require('crypto');
const Payment = require('../models/Payment');
const { generateCode } = require('../utils/helpers');

function getWebhookSecret() {
  return process.env.PAYMENT_WEBHOOK_SECRET || 'ridenow_webhook_dev_secret_2026';
}

function getGatewayMode() {
  return process.env.PAYMENT_GATEWAY_MODE || 'test';
}

function signPayload(payloadString) {
  return crypto.createHmac('sha256', getWebhookSecret()).update(payloadString).digest('hex');
}

function verifySignature(orderId, paymentId, signature) {
  const expected = signPayload(`${orderId}|${paymentId}`);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature || '')));
  } catch {
    return false;
  }
}

/**
 * Initiate a server-side payment order (never marks successful prematurely).
 */
async function createPaymentOrder({ userId, bookingType, bookingId, amount, method, metadata = {} }) {
  const transactionId = generateCode('TXN', 8);
  const invoiceNumber = generateCode('INV', 8);
  const gatewayMode = getGatewayMode();
  const gatewayOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;

  const payment = await Payment.create({
    transactionId,
    invoiceNumber,
    userId,
    bookingType,
    rideBookingId: bookingType === 'ride' ? bookingId : null,
    busBookingId: bookingType === 'bus' ? bookingId : null,
    amount,
    currency: 'INR',
    method,
    gatewayMode,
    gatewayOrderId,
    status: 'pending',
    metadata,
  });

  // In test mode, generate a server-issued verification token for the client checkout step
  // so verification still passes through cryptographic HMAC validation on /api/payments/verify.
  const testCheckoutToken =
    gatewayMode === 'test'
      ? {
          gatewayPaymentId: `pay_test_${crypto.randomBytes(6).toString('hex')}`,
          get signature() {
            return signPayload(`${gatewayOrderId}|${this.gatewayPaymentId}`);
          },
        }
      : null;

  return {
    payment,
    gatewayOrderId,
    gatewayMode,
    keyId: process.env.PAYMENT_GATEWAY_KEY_ID || 'test_key_ridenow',
    testVerification: testCheckoutToken
      ? {
          gatewayPaymentId: testCheckoutToken.gatewayPaymentId,
          gatewaySignature: signPayload(`${gatewayOrderId}|${testCheckoutToken.gatewayPaymentId}`),
        }
      : null,
  };
}

module.exports = {
  createPaymentOrder,
  signPayload,
  verifySignature,
  getGatewayMode,
};
