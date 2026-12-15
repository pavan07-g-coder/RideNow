const mongoose = require('mongoose');

const seatLockSchema = new mongoose.Schema(
  {
    seatNumber: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lockToken: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false }
);

const scheduleSchema = new mongoose.Schema(
  {
    operatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusOperator',
      required: true,
      index: true,
    },
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
      index: true,
    },
    journeyDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    departureTime: {
      type: String, // HH:mm
      required: true,
    },
    arrivalTime: {
      type: String, // HH:mm
      required: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 50,
    },
    totalSeats: {
      type: Number,
      required: true,
      min: 1,
    },
    availableSeatsCount: {
      type: Number,
      required: true,
      min: 0,
    },
    bookedSeats: [{ type: String, uppercase: true, trim: true }],
    seatLocks: [seatLockSchema],
    status: {
      type: String,
      enum: ['scheduled', 'departed', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    cancellationPolicy: {
      refundableBeforeHours: { type: Number, default: 6 },
      refundPercent: { type: Number, default: 80 },
    },
  },
  { timestamps: true }
);

scheduleSchema.index({ journeyDate: 1, status: 1 });
scheduleSchema.index({ routeId: 1, journeyDate: 1, status: 1 });

module.exports = mongoose.model('Schedule', scheduleSchema);
