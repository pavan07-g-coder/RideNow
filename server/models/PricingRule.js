const mongoose = require('mongoose');

const pricingRuleSchema = new mongoose.Schema(
  {
    vehicleCategory: {
      type: String,
      enum: ['bike', 'auto', 'cab'],
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      required: true,
    },
    baseFare: {
      type: Number,
      required: true,
      min: 0,
    },
    perKmRate: {
      type: Number,
      required: true,
      min: 0,
    },
    minimumFare: {
      type: Number,
      required: true,
      min: 0,
    },
    platformFee: {
      type: Number,
      default: 10,
      min: 0,
    },
    surgeMultiplier: {
      type: Number,
      default: 1.0,
      min: 1.0,
      max: 3.0,
    },
    nightSurchargePercent: {
      type: Number,
      default: 15,
      min: 0,
      max: 100,
    },
    driverSharePercent: {
      type: Number,
      default: 82,
      min: 50,
      max: 95,
    },
    cancellationFee: {
      type: Number,
      default: 25,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PricingRule', pricingRuleSchema);
