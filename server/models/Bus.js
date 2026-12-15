const mongoose = require('mongoose');

const busSchema = new mongoose.Schema(
  {
    operatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusOperator',
      required: true,
      index: true,
    },
    busName: {
      type: String,
      required: [true, 'Bus name is required'],
      trim: true,
    },
    busNumber: {
      type: String,
      required: [true, 'Bus registration number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    busType: {
      type: String,
      enum: ['AC Sleeper', 'AC Seater', 'Non-AC Seater', 'Volvo Multi-Axle', 'Electric Coach'],
      required: true,
      index: true,
    },
    totalSeats: {
      type: Number,
      required: true,
      min: 12,
      max: 60,
      default: 32,
    },
    seatLayout: {
      rows: { type: Number, default: 8 },
      leftCols: { type: Number, default: 2 },
      rightCols: { type: Number, default: 2 },
      deckType: { type: String, enum: ['single', 'sleeper'], default: 'single' },
    },
    amenities: [{ type: String, trim: true }],
    photoUrls: [{ type: String }],
    status: {
      type: String,
      enum: ['active', 'maintenance', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Bus', busSchema);
