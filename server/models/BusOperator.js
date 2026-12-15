const mongoose = require('mongoose');

const busOperatorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    operatorName: {
      type: String,
      required: [true, 'Operator name is required'],
      trim: true,
      maxlength: 120,
    },
    contactPerson: {
      type: String,
      required: [true, 'Contact person is required'],
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Business address is required'],
      trim: true,
      maxlength: 300,
    },
    businessIdNumber: {
      type: String,
      required: [true, 'Business registration / GST / Permit ID is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    registrationDocUrl: {
      type: String,
      default: '',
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

busOperatorSchema.index({ approvalStatus: 1, operatorName: 1 });

module.exports = mongoose.model('BusOperator', busOperatorSchema);
