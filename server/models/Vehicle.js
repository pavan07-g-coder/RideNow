const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema(
  {
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true,
      index: true,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    category: {
      type: String,
      enum: ['bike', 'auto', 'cab'],
      required: true,
      index: true,
    },
    registrationNumber: {
      type: String,
      required: [true, 'Vehicle registration number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    model: {
      type: String,
      required: [true, 'Vehicle model is required'],
      trim: true,
    },
    photoUrl: {
      type: String,
      default: '',
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 8,
    },
    color: {
      type: String,
      default: 'White',
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'maintenance', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

vehicleSchema.index({ category: 1, status: 1 });

module.exports = mongoose.model('Vehicle', vehicleSchema);
