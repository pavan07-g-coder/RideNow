const mongoose = require('mongoose');

const rideLocationSchema = new mongoose.Schema(
  {
    rideId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RideBooking',
      required: true,
      index: true,
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true,
    },
    lat: {
      type: Number,
      required: true,
    },
    lng: {
      type: Number,
      required: true,
    },
    heading: {
      type: Number,
      default: 0,
    },
    speedKmh: {
      type: Number,
      default: 0,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

rideLocationSchema.index({ rideId: 1, recordedAt: -1 });

module.exports = mongoose.model('RideLocation', rideLocationSchema);
