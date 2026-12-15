const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema(
  {
    city: { type: String, required: true, trim: true },
    stopName: { type: String, required: true, trim: true },
    arrivalOffsetMin: { type: Number, default: 0 },
    kmFromOrigin: { type: Number, default: 0 },
  },
  { _id: false }
);

const routeSchema = new mongoose.Schema(
  {
    operatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusOperator',
      required: true,
      index: true,
    },
    routeName: {
      type: String,
      required: true,
      trim: true,
    },
    originCity: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    destinationCity: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    intermediateStops: [stopSchema],
    distanceKm: {
      type: Number,
      required: true,
      min: 5,
    },
    estimatedDurationMin: {
      type: Number,
      required: true,
      min: 15,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

routeSchema.index({ originCity: 1, destinationCity: 1, isActive: 1 });

module.exports = mongoose.model('Route', routeSchema);
