const User = require('../models/User');
const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const RideBooking = require('../models/RideBooking');
const BusOperator = require('../models/BusOperator');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const BusBooking = require('../models/BusBooking');
const Payment = require('../models/Payment');
const Promotion = require('../models/Promotion');
const PricingRule = require('../models/PricingRule');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { ensurePricingRules } = require('../services/fareService');
const { notifyUser } = require('../services/notificationService');
const { logAudit } = require('../services/auditService');
const { generateCode, getPagination } = require('../utils/helpers');

exports.getDashboard = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalDrivers,
      pendingDrivers,
      approvedDrivers,
      totalRides,
      activeRides,
      completedRides,
      totalBuses,
      totalOperators,
      pendingOperators,
      totalBusReservations,
      paymentAgg,
      rideTrendAgg,
      busTrendAgg,
    ] = await Promise.all([
      User.countDocuments({ role: 'rider' }),
      Driver.countDocuments(),
      Driver.countDocuments({ approvalStatus: 'pending' }),
      Driver.countDocuments({ approvalStatus: 'approved' }),
      RideBooking.countDocuments(),
      RideBooking.countDocuments({ status: { $in: ['searching', 'driver_assigned', 'driver_accepted', 'driver_arriving', 'ride_started'] } }),
      RideBooking.countDocuments({ status: 'ride_completed' }),
      Bus.countDocuments(),
      BusOperator.countDocuments(),
      BusOperator.countDocuments({ approvalStatus: 'pending' }),
      BusBooking.countDocuments({ bookingStatus: 'confirmed' }),
      Payment.aggregate([
        {
          $group: {
            _id: '$status',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
      RideBooking.aggregate([
        { $group: { _id: '$vehicleCategory', count: { $sum: 1 }, revenue: { $sum: '$fareBreakdown.totalFare' } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'successful' } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$amount' },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 14 },
      ]),
    ]);

    const paymentStats = { successful: 0, pending: 0, failed: 0, refunded: 0, totalRevenue: 0 };
    for (const p of paymentAgg) {
      paymentStats[p._id] = p.count;
      if (p._id === 'successful') paymentStats.totalRevenue = p.totalAmount;
    }

    return res.json({
      success: true,
      overview: {
        totalUsers,
        totalDrivers,
        pendingDrivers,
        approvedDrivers,
        totalRides,
        activeRides,
        completedRides,
        totalBuses,
        totalOperators,
        pendingOperators,
        totalBusReservations,
        totalRevenue: paymentStats.totalRevenue,
        paymentStats,
      },
      charts: {
        ridesByCategory: rideTrendAgg,
        revenueTimeline: busTrendAgg,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getUsers = async (req, res, next) => {
  try {
    const { search = '', role = '', status = '' } = req.query;
    const { page, limit, skip } = getPagination(req.query);
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.status = status;
    if (search.trim()) {
      const re = new RegExp(search.trim(), 'i');
      filter.$or = [{ fullName: re }, { email: re }, { mobile: re }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).select('-passwordHash').sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    return res.json({ success: true, users, pagination: { page, limit, total } });
  } catch (err) {
    next(err);
  }
};

exports.updateUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot suspend your own admin account.' });
    }

    const user = await User.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true }).select('-passwordHash');
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (user.role === 'driver' && status === 'suspended') {
      await Driver.updateOne({ userId: user._id }, { $set: { approvalStatus: 'suspended', isOnline: false, isAvailable: false } });
    }

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: `USER_${status.toUpperCase()}`,
      targetCollection: 'users',
      targetId: user._id,
      summary: `${req.user.fullName} set user ${user.email} status to ${status}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: `User account ${status}.`, user });
  } catch (err) {
    next(err);
  }
};

exports.getDrivers = async (req, res, next) => {
  try {
    const filter = req.query.status ? { approvalStatus: req.query.status } : {};
    const drivers = await Driver.find(filter)
      .populate('userId', 'fullName email mobile status profilePhoto createdAt')
      .sort({ createdAt: -1 });
    const vehicles = await Vehicle.find({ driverId: { $in: drivers.map((d) => d._id) } });
    const vehicleMap = new Map(vehicles.map((v) => [v.driverId.toString(), v]));

    const enriched = drivers.map((d) => ({
      ...d.toObject(),
      vehicle: vehicleMap.get(d._id.toString()) || null,
    }));

    return res.json({ success: true, drivers: enriched });
  } catch (err) {
    next(err);
  }
};

async function reviewDriver(req, res, status, reason = '') {
  const driver = await Driver.findById(req.params.id).populate('userId', 'fullName email');
  if (!driver) return res.status(404).json({ success: false, message: 'Driver not found.' });

  driver.approvalStatus = status;
  driver.rejectionReason = reason;
  driver.reviewedBy = req.user._id;
  driver.reviewedAt = new Date();
  if (status !== 'approved') {
    driver.isOnline = false;
    driver.isAvailable = false;
  }
  await driver.save();

  await notifyUser({
    userId: driver.userId._id,
    role: 'driver',
    title: `Driver Application ${status.charAt(0).toUpperCase() + status.slice(1)}`,
    message:
      status === 'approved'
        ? 'Congratulations! Your driver profile is approved. You can now go online and accept rides.'
        : `Your driver status was updated to ${status}.${reason ? ` Reason: ${reason}` : ''}`,
    type: 'approval',
    relatedId: driver._id,
  });

  await logAudit({
    actorId: req.user._id,
    actorRole: req.user.role,
    action: `DRIVER_${status.toUpperCase()}`,
    targetCollection: 'drivers',
    targetId: driver._id,
    summary: `Driver ${driver.userId.fullName} set to ${status}${reason ? ` (${reason})` : ''}`,
    ipAddress: req.ip,
  });

  return res.json({ success: true, message: `Driver ${status}.`, driver });
}

exports.approveDriver = async (req, res, next) => {
  try {
    return await reviewDriver(req, res, 'approved');
  } catch (err) {
    next(err);
  }
};

exports.rejectDriver = async (req, res, next) => {
  try {
    return await reviewDriver(req, res, 'rejected', req.body.reason || 'Documents could not be verified.');
  } catch (err) {
    next(err);
  }
};

exports.suspendDriver = async (req, res, next) => {
  try {
    return await reviewDriver(req, res, 'suspended', req.body.reason || 'Suspended by administrator.');
  } catch (err) {
    next(err);
  }
};

exports.getOperators = async (req, res, next) => {
  try {
    const filter = req.query.status ? { approvalStatus: req.query.status } : {};
    const operators = await BusOperator.find(filter)
      .populate('userId', 'fullName email mobile status')
      .sort({ createdAt: -1 });
    return res.json({ success: true, operators });
  } catch (err) {
    next(err);
  }
};

exports.updateOperatorStatus = async (req, res, next) => {
  try {
    const { approvalStatus, reason = '' } = req.body;
    if (!['approved', 'rejected', 'suspended'].includes(approvalStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid operator status.' });
    }
    const operator = await BusOperator.findById(req.params.id);
    if (!operator) return res.status(404).json({ success: false, message: 'Operator not found.' });

    operator.approvalStatus = approvalStatus;
    operator.rejectionReason = reason;
    operator.reviewedBy = req.user._id;
    operator.reviewedAt = new Date();
    await operator.save();

    await notifyUser({
      userId: operator.userId,
      role: 'operator',
      title: `Operator Account ${approvalStatus.toUpperCase()}`,
      message:
        approvalStatus === 'approved'
          ? `Your bus operator account (${operator.operatorName}) is approved! You can now publish buses and schedules.`
          : `Operator status changed to ${approvalStatus}.${reason ? ` Reason: ${reason}` : ''}`,
      type: 'approval',
      relatedId: operator._id,
    });

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: `OPERATOR_${approvalStatus.toUpperCase()}`,
      targetCollection: 'busOperators',
      targetId: operator._id,
      summary: `Bus operator ${operator.operatorName} set to ${approvalStatus}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: `Operator ${approvalStatus}.`, operator });
  } catch (err) {
    next(err);
  }
};

exports.getVehiclesAndPricing = async (req, res, next) => {
  try {
    const [vehicles, pricingRules] = await Promise.all([
      Vehicle.find()
        .populate({ path: 'driverId', select: 'approvalStatus isOnline', populate: { path: 'userId', select: 'fullName mobile' } })
        .sort({ createdAt: -1 }),
      ensurePricingRules(),
    ]);
    return res.json({ success: true, vehicles, pricingRules });
  } catch (err) {
    next(err);
  }
};

exports.updatePricingRule = async (req, res, next) => {
  try {
    const { baseFare, perKmRate, minimumFare, platformFee, surgeMultiplier, nightSurchargePercent, driverSharePercent } = req.body;
    const rule = await PricingRule.findOneAndUpdate(
      { vehicleCategory: req.params.category },
      {
        $set: {
          ...(baseFare !== undefined ? { baseFare: Number(baseFare) } : {}),
          ...(perKmRate !== undefined ? { perKmRate: Number(perKmRate) } : {}),
          ...(minimumFare !== undefined ? { minimumFare: Number(minimumFare) } : {}),
          ...(platformFee !== undefined ? { platformFee: Number(platformFee) } : {}),
          ...(surgeMultiplier !== undefined ? { surgeMultiplier: Number(surgeMultiplier) } : {}),
          ...(nightSurchargePercent !== undefined ? { nightSurchargePercent: Number(nightSurchargePercent) } : {}),
          ...(driverSharePercent !== undefined ? { driverSharePercent: Number(driverSharePercent) } : {}),
          updatedBy: req.user._id,
        },
      },
      { new: true, runValidators: true }
    );
    if (!rule) return res.status(404).json({ success: false, message: 'Pricing rule not found.' });

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'PRICING_UPDATED',
      targetCollection: 'pricingRules',
      targetId: rule._id,
      summary: `Updated ${rule.vehicleCategory} pricing: base ₹${rule.baseFare}, ₹${rule.perKmRate}/km, surge ${rule.surgeMultiplier}x`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Pricing rule updated.', rule });
  } catch (err) {
    next(err);
  }
};

exports.getRides = async (req, res, next) => {
  try {
    const filter = req.query.status ? { status: req.query.status } : {};
    const rides = await RideBooking.find(filter)
      .populate('riderId', 'fullName mobile email')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile' } })
      .populate('vehicleId', 'category registrationNumber model')
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({ success: true, rides });
  } catch (err) {
    next(err);
  }
};

exports.getBusOverview = async (req, res, next) => {
  try {
    const [buses, routes, schedules, reservations] = await Promise.all([
      Bus.find().populate('operatorId', 'operatorName').sort({ createdAt: -1 }),
      Route.find().populate('operatorId', 'operatorName').sort({ createdAt: -1 }),
      Schedule.find()
        .populate('operatorId', 'operatorName')
        .populate('busId', 'busName busNumber busType')
        .populate('routeId', 'routeName originCity destinationCity')
        .sort({ journeyDate: -1 })
        .limit(100),
      BusBooking.find()
        .populate('userId', 'fullName email mobile')
        .populate('operatorId', 'operatorName')
        .populate('busId', 'busName busNumber')
        .populate('routeId', 'originCity destinationCity')
        .populate('scheduleId', 'journeyDate departureTime')
        .sort({ createdAt: -1 })
        .limit(100),
    ]);
    return res.json({ success: true, buses, routes, schedules, reservations });
  } catch (err) {
    next(err);
  }
};

exports.getPayments = async (req, res, next) => {
  try {
    const filter = req.query.status ? { status: req.query.status } : {};
    const payments = await Payment.find(filter)
      .populate('userId', 'fullName email mobile')
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({ success: true, payments });
  } catch (err) {
    next(err);
  }
};

exports.refundPayment = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment record not found.' });
    if (payment.status !== 'successful') {
      return res.status(400).json({ success: false, message: 'Only successful payments can be refunded.' });
    }

    const amount = Number(req.body.refundAmount) || payment.amount;
    payment.status = 'refunded';
    payment.refundAmount = Math.min(payment.amount, amount);
    payment.refundId = generateCode('RFD', 8);
    payment.refundedAt = new Date();
    await payment.save();

    if (payment.rideBookingId) {
      await RideBooking.findByIdAndUpdate(payment.rideBookingId, { $set: { paymentStatus: 'refunded' } });
    }
    if (payment.busBookingId) {
      await BusBooking.findByIdAndUpdate(payment.busBookingId, { $set: { paymentStatus: 'refunded' } });
    }

    await notifyUser({
      userId: payment.userId,
      role: 'rider',
      title: 'Refund Processed',
      message: `Refund of ₹${payment.refundAmount} issued for ${payment.transactionId}.`,
      type: 'payment',
      relatedId: payment._id,
    });

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'PAYMENT_REFUNDED',
      targetCollection: 'payments',
      targetId: payment._id,
      summary: `Refunded ₹${payment.refundAmount} for ${payment.transactionId}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Refund processed.', payment });
  } catch (err) {
    next(err);
  }
};

exports.getPromotions = async (req, res, next) => {
  try {
    const promotions = await Promotion.find().sort({ createdAt: -1 });
    return res.json({ success: true, promotions });
  } catch (err) {
    next(err);
  }
};

exports.createPromotion = async (req, res, next) => {
  try {
    const {
      code,
      title,
      description,
      applicableTo,
      discountType,
      discountValue,
      maxDiscountAmount,
      minBookingValue,
      validFrom,
      validUntil,
      usageLimit,
    } = req.body;

    const promo = await Promotion.create({
      code: code.toUpperCase().trim(),
      title: title.trim(),
      description: description || '',
      applicableTo: applicableTo || 'all',
      discountType,
      discountValue: Number(discountValue),
      maxDiscountAmount: Number(maxDiscountAmount) || 200,
      minBookingValue: Number(minBookingValue) || 0,
      validFrom: validFrom ? new Date(validFrom) : new Date(),
      validUntil: new Date(validUntil),
      usageLimit: Number(usageLimit) || 1000,
      isActive: true,
      createdBy: req.user._id,
    });

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'PROMO_CREATED',
      targetCollection: 'promotions',
      targetId: promo._id,
      summary: `Created promo code ${promo.code}`,
      ipAddress: req.ip,
    });

    return res.status(201).json({ success: true, message: 'Promotion created.', promotion: promo });
  } catch (err) {
    next(err);
  }
};

exports.togglePromotion = async (req, res, next) => {
  try {
    const promo = await Promotion.findById(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Promotion not found.' });
    promo.isActive = !promo.isActive;
    await promo.save();
    return res.json({ success: true, message: `Promotion ${promo.isActive ? 'enabled' : 'disabled'}.`, promotion: promo });
  } catch (err) {
    next(err);
  }
};

exports.getSafetyAndAudit = async (req, res, next) => {
  try {
    const [complaints, auditLogs] = await Promise.all([
      Complaint.find().populate('reporterId', 'fullName email mobile role').sort({ createdAt: -1 }),
      AuditLog.find().populate('actorId', 'fullName email role').sort({ createdAt: -1 }).limit(100),
    ]);
    return res.json({ success: true, complaints, auditLogs });
  } catch (err) {
    next(err);
  }
};

exports.updateComplaint = async (req, res, next) => {
  try {
    const { status, adminNotes } = req.body;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    if (status) complaint.status = status;
    if (adminNotes !== undefined) complaint.adminNotes = adminNotes;
    if (status === 'resolved' || status === 'dismissed') {
      complaint.resolvedBy = req.user._id;
      complaint.resolvedAt = new Date();
    }
    await complaint.save();

    await logAudit({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'COMPLAINT_UPDATED',
      targetCollection: 'complaints',
      targetId: complaint._id,
      summary: `Updated complaint "${complaint.subject}" to ${complaint.status}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, message: 'Complaint updated.', complaint });
  } catch (err) {
    next(err);
  }
};

exports.getReports = async (req, res, next) => {
  try {
    const [rideSummary, busSummary, paymentSummary] = await Promise.all([
      RideBooking.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            grossFare: { $sum: '$fareBreakdown.totalFare' },
          },
        },
      ]),
      BusBooking.aggregate([
        {
          $group: {
            _id: '$bookingStatus',
            count: { $sum: 1 },
            seats: { $sum: { $size: '$seats' } },
            revenue: { $sum: '$totalAmount' },
          },
        },
      ]),
      Payment.aggregate([
        {
          $group: {
            _id: '$method',
            count: { $sum: 1 },
            amount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    return res.json({ success: true, reports: { rideSummary, busSummary, paymentSummary } });
  } catch (err) {
    next(err);
  }
};
