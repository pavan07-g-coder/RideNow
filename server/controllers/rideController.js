const RideBooking = require('../models/RideBooking');
const RideLocation = require('../models/RideLocation');
const Driver = require('../models/Driver');
const Promotion = require('../models/Promotion');
const { estimateRideFares, ensurePricingRules, computeCategoryFare, validatePromoCode } = require('../services/fareService');
const { findAndAssignBestDriver, clearOfferTimer } = require('../services/driverMatchingService');
const { notifyUser, getSocketIO } = require('../services/notificationService');
const { generateCode, generateOtp, haversineDistanceKm } = require('../utils/helpers');

async function canAccessRide(ride, user) {
  if (user.role === 'admin') return true;
  if (ride.riderId && ride.riderId._id ? ride.riderId._id.toString() === user._id.toString() : ride.riderId.toString() === user._id.toString()) {
    return true;
  }
  if (user.role === 'driver') {
    const driver = await Driver.findOne({ userId: user._id }).select('_id');
    const assignedDriverId = ride.driverId?._id ? ride.driverId._id.toString() : ride.driverId?.toString();
    if (driver && assignedDriverId === driver._id.toString()) return true;
  }
  return false;
}

exports.estimateFare = async (req, res, next) => {
  try {
    const { pickup, destination, promoCode } = req.body;
    if (!pickup?.lat || !pickup?.lng || !destination?.lat || !destination?.lng) {
      return res.status(400).json({ success: false, message: 'Valid pickup and destination coordinates are required.' });
    }
    const result = await estimateRideFares({ pickup, destination, promoCode });
    return res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

exports.bookRide = async (req, res, next) => {
  try {
    const { pickup, destination, vehicleCategory, paymentMethod = 'upi', promoCode = '' } = req.body;

    const existingActive = await RideBooking.findOne({
      riderId: req.user._id,
      status: { $in: ['searching', 'driver_assigned', 'driver_accepted', 'driver_arriving', 'ride_started'] },
    });
    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: 'You already have an active ride in progress.',
        activeRideId: existingActive._id,
      });
    }

    const rules = await ensurePricingRules();
    const rule = rules.find((r) => r.vehicleCategory === vehicleCategory);
    if (!rule) {
      return res.status(400).json({ success: false, message: 'Invalid vehicle category.' });
    }

    // Backend calculates actual distance and fare; never trust frontend fare values
    const distanceKm = haversineDistanceKm(pickup.lat, pickup.lng, destination.lat, destination.lng);
    const speedMap = { bike: 32, auto: 25, cab: 28 };
    const estimatedDurationMin = Math.max(4, Math.round((distanceKm / (speedMap[vehicleCategory] || 28)) * 60));

    const preDiscount = computeCategoryFare(rule, distanceKm, 0);
    const promoCheck = await validatePromoCode({
      code: promoCode,
      subtotal: preDiscount.totalFare,
      scope: 'ride',
    });

    const fareBreakdown = computeCategoryFare(rule, distanceKm, promoCheck.discountAmount);
    if (promoCheck.valid && promoCheck.promo) {
      await Promotion.findByIdAndUpdate(promoCheck.promo._id, { $inc: { usedCount: 1 } });
    }

    const ride = await RideBooking.create({
      bookingCode: generateCode('RN', 6),
      riderId: req.user._id,
      vehicleCategory,
      pickup,
      destination,
      distanceKm,
      estimatedDurationMin,
      fareBreakdown,
      promoCode: promoCheck.valid ? promoCode.trim().toUpperCase() : '',
      status: 'searching',
      paymentStatus: 'pending',
      paymentMethod,
      otpCode: generateOtp(),
    });

    await notifyUser({
      userId: req.user._id,
      role: 'rider',
      title: 'Ride Booking Confirmed',
      message: `Searching for a nearby ${vehicleCategory} driver for ${ride.bookingCode}.`,
      type: 'ride',
      relatedId: ride._id,
    });

    // Attempt immediate driver matching
    const matchedRide = await findAndAssignBestDriver(ride._id);
    const finalRide =
      matchedRide ||
      (await RideBooking.findById(ride._id).populate('riderId', 'fullName mobile profilePhoto'));

    return res.status(201).json({
      success: true,
      message: matchedRide
        ? 'Ride booked and matched with a nearby driver.'
        : 'Ride booked. Currently searching for available drivers nearby.',
      ride: finalRide,
      driverFound: Boolean(matchedRide),
    });
  } catch (err) {
    next(err);
  }
};

exports.retryMatching = async (req, res, next) => {
  try {
    const ride = await RideBooking.findOne({ _id: req.params.id, riderId: req.user._id });
    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found.' });
    if (ride.status !== 'searching') {
      return res.status(400).json({ success: false, message: 'Retry is only available while searching for a driver.' });
    }

    ride.rejectedDriverIds = [];
    await ride.save();
    const matchedRide = await findAndAssignBestDriver(ride._id);

    return res.json({
      success: true,
      driverFound: Boolean(matchedRide),
      ride: matchedRide || ride,
      message: matchedRide ? 'Driver matched!' : 'No drivers available right now. Please try again shortly.',
    });
  } catch (err) {
    next(err);
  }
};

exports.getRide = async (req, res, next) => {
  try {
    const ride = await RideBooking.findById(req.params.id)
      .populate('riderId', 'fullName mobile profilePhoto')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
      .populate('vehicleId');

    if (!ride) return res.status(404).json({ success: false, message: 'Ride booking not found.' });
    if (!(await canAccessRide(ride, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this ride.' });
    }

    return res.json({ success: true, ride });
  } catch (err) {
    next(err);
  }
};

exports.trackRide = async (req, res, next) => {
  try {
    const ride = await RideBooking.findById(req.params.id)
      .populate('riderId', 'fullName mobile')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
      .populate('vehicleId');

    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found.' });
    if (!(await canAccessRide(ride, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to track this ride.' });
    }

    const activeStatuses = ['driver_assigned', 'driver_accepted', 'driver_arriving', 'ride_started'];
    const isTrackingActive = activeStatuses.includes(ride.status);

    let driverLocation = null;
    if (isTrackingActive && ride.driverId) {
      const latestPoint = await RideLocation.findOne({ rideId: ride._id }).sort({ recordedAt: -1 });
      if (latestPoint) {
        driverLocation = {
          lat: latestPoint.lat,
          lng: latestPoint.lng,
          heading: latestPoint.heading,
          speedKmh: latestPoint.speedKmh,
          updatedAt: latestPoint.recordedAt,
        };
      } else if (ride.driverId.currentLocation?.coordinates) {
        driverLocation = {
          lat: ride.driverId.currentLocation.coordinates[1],
          lng: ride.driverId.currentLocation.coordinates[0],
          updatedAt: ride.driverId.currentLocation.updatedAt,
        };
      }
    }

    return res.json({
      success: true,
      rideStatus: ride.status,
      isTrackingActive,
      driverLocation,
      etaMinutes: ride.etaMinutes,
      ride,
    });
  } catch (err) {
    next(err);
  }
};

exports.cancelRide = async (req, res, next) => {
  try {
    const ride = await RideBooking.findById(req.params.id);
    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found.' });
    if (!(await canAccessRide(ride, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this ride.' });
    }

    if (['ride_completed', 'cancelled'].includes(ride.status)) {
      return res.status(400).json({ success: false, message: `Ride is already ${ride.status}.` });
    }

    clearOfferTimer(ride._id);
    const prevDriverId = ride.driverId;

    ride.status = 'cancelled';
    ride.cancelledBy = req.user.role;
    ride.cancellationReason = req.body.reason || 'Cancelled by user';
    ride.currentOfferDriverId = null;
    await ride.save();

    if (prevDriverId) {
      const drv = await Driver.findById(prevDriverId);
      if (drv) {
        if (drv.activeRideId && drv.activeRideId.toString() === ride._id.toString()) {
          drv.activeRideId = null;
          drv.isAvailable = drv.isOnline;
          await drv.save();
        }
        await notifyUser({
          userId: drv.userId,
          role: 'driver',
          title: 'Ride Cancelled',
          message: `Ride ${ride.bookingCode} was cancelled (${ride.cancellationReason}).`,
          type: 'ride',
          relatedId: ride._id,
        });
      }
    }

    await notifyUser({
      userId: ride.riderId,
      role: 'rider',
      title: 'Ride Cancelled',
      message: `Your ride ${ride.bookingCode} has been cancelled.`,
      type: 'ride',
      relatedId: ride._id,
    });

    const populated = await RideBooking.findById(ride._id)
      .populate('riderId', 'fullName mobile')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
      .populate('vehicleId');

    const io = getSocketIO();
    if (io) {
      io.to(`ride:${ride._id}`).emit('ride:updated', populated);
      if (prevDriverId) {
        const drv = await Driver.findById(prevDriverId).select('userId');
        if (drv) io.to(`user:${drv.userId}`).emit('ride:updated', populated);
      }
    }

    return res.json({ success: true, message: 'Ride cancelled.', ride: populated });
  } catch (err) {
    next(err);
  }
};

exports.sendMessage = async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required.' });
    }

    const ride = await RideBooking.findById(req.params.id);
    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found.' });

    const isRider = ride.riderId.toString() === req.user._id.toString();
    let isAssignedDriver = false;
    let driverDoc = null;
    if (req.user.role === 'driver') {
      driverDoc = await Driver.findOne({ userId: req.user._id });
      isAssignedDriver = Boolean(driverDoc && ride.driverId && ride.driverId.toString() === driverDoc._id.toString());
    }

    if (!isRider && !isAssignedDriver) {
      return res.status(403).json({
        success: false,
        message: 'Only the rider and assigned driver can exchange messages on this booking.',
      });
    }

    const msg = {
      senderId: req.user._id,
      senderRole: isRider ? 'rider' : 'driver',
      senderName: req.user.fullName,
      text: text.trim().slice(0, 500),
      createdAt: new Date(),
    };

    ride.messages.push(msg);
    await ride.save();

    const savedMsg = ride.messages[ride.messages.length - 1];
    const io = getSocketIO();
    if (io) {
      io.to(`ride:${ride._id}`).emit('ride:message', { rideId: ride._id, message: savedMsg });
    }

    return res.status(201).json({ success: true, message: savedMsg });
  } catch (err) {
    next(err);
  }
};
