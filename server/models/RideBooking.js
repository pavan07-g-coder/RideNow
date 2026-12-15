const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const rideMessageSchema = new mongoose.Schema(
  {
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['rider', 'driver'], required: true },
    senderName: { type: String, required: true },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const rideBookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
    },
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
      index: true,
    },
    vehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null,
    },
    vehicleCategory: {
      type: String,
      enum: ['bike', 'auto', 'cab'],
      required: true,
      index: true,
    },
    pickup: {
      type: pointSchema,
      required: true,
    },
    destination: {
      type: pointSchema,
      required: true,
    },
    distanceKm: {
      type: Number,
      required: true,
      min: 0.1,
    },
    estimatedDurationMin: {
      type: Number,
      required: true,
      min: 1,
    },
    fareBreakdown: {
      baseFare: { type: Number, required: true },
      distanceFare: { type: Number, required: true },
      perKmRate: { type: Number, required: true },
      platformFee: { type: Number, default: 0 },
      surgeMultiplier: { type: Number, default: 1 },
      surgeAmount: { type: Number, default: 0 },
      nightSurcharge: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
      totalFare: { type: Number, required: true },
      driverEarnings: { type: Number, default: 0 },
      currency: { type: String, default: 'INR' },
    },
    promoCode: {
      type: String,
      default: '',
      uppercase: true,
    },
    status: {
      type: String,
      enum: [
        'searching',
        'driver_assigned',
        'driver_accepted',
        'driver_arriving',
        'ride_started',
        'ride_completed',
        'cancelled',
      ],
      default: 'searching',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'successful', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'wallet', 'cash'],
      default: 'upi',
    },
    otpCode: {
      type: String,
      required: true,
    },
    etaMinutes: {
      type: Number,
      default: 4,
    },
    currentOfferDriverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
    },
    offerExpiresAt: {
      type: Date,
      default: null,
    },
    rejectedDriverIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Driver',
      },
    ],
    messages: [rideMessageSchema],
    cancelledBy: {
      type: String,
      enum: ['rider', 'driver', 'admin', 'system', ''],
      default: '',
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

rideBookingSchema.index({ riderId: 1, createdAt: -1 });
rideBookingSchema.index({ driverId: 1, status: 1 });
rideBookingSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('RideBooking', rideBookingSchema);
