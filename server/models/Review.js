const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    bookingType: {
      type: String,
      enum: ['ride', 'bus'],
      required: true,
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
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
    },
    operatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusOperator',
      default: null,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { timestamps: true }
);

reviewSchema.index({ driverId: 1, createdAt: -1 });
reviewSchema.index({ operatorId: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
