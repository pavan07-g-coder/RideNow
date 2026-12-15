const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookingType: {
      type: String,
      enum: ['ride', 'bus'],
      required: true,
      index: true,
    },
    rideBookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RideBooking',
      default: null,
    },
    busBookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusBooking',
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    method: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'wallet', 'cash'],
      required: true,
    },
    gatewayMode: {
      type: String,
      enum: ['test', 'razorpay', 'stripe'],
      default: 'test',
    },
    gatewayOrderId: { type: String, default: '' },
    gatewayPaymentId: { type: String, default: '' },
    gatewaySignature: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'successful', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    refundId: { type: String, default: '' },
    refundAmount: { type: Number, default: 0 },
    refundedAt: { type: Date, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ rideBookingId: 1 });
paymentSchema.index({ busBookingId: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
