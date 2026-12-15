const mongoose = require('mongoose');

const driverSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    address: {
      type: String,
      required: [true, 'Driver address is required'],
      trim: true,
      maxlength: 300,
    },
    profilePhoto: {
      type: String,
      default: '',
    },
    licenceNumber: {
      type: String,
      required: [true, 'Driving licence number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    licenceDocumentUrl: {
      type: String,
      required: [true, 'Driving licence document is required'],
    },
    licenceExpiryDate: {
      type: Date,
      required: [true, 'Licence expiry date is required'],
    },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    isOnline: {
      type: Boolean,
      default: false,
      index: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
    activeRideId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RideBooking',
      default: null,
    },
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: [77.5946, 12.9716],
      },
      address: {
        type: String,
        default: '',
      },
      updatedAt: {
        type: Date,
        default: Date.now,
      },
    },
    totalEarnings: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedRidesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    ratingAverage: {
      type: Number,
      default: 4.8,
      min: 1,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

driverSchema.index({ currentLocation: '2dsphere' });
driverSchema.index({ approvalStatus: 1, isOnline: 1, isAvailable: 1 });

module.exports = mongoose.model('Driver', driverSchema);
