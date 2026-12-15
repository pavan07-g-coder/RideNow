const User = require('../models/User');
const RideBooking = require('../models/RideBooking');
const BusBooking = require('../models/BusBooking');
const Notification = require('../models/Notification');
const Complaint = require('../models/Complaint');
const Review = require('../models/Review');
const Driver = require('../models/Driver');
const { notifyAdmins } = require('../services/notificationService');
const { getPagination } = require('../utils/helpers');

exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-passwordHash');
    return res.json({ success: true, profile: user });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { fullName, mobile, currentLocation, savedLocations } = req.body;
    const updates = {};

    if (fullName) updates.fullName = fullName.trim();
    if (mobile) updates.mobile = mobile.trim();
    if (req.file) updates.profilePhoto = `/uploads/${req.file.filename}`;
    if (currentLocation && typeof currentLocation.lat === 'number' && typeof currentLocation.lng === 'number') {
      updates.currentLocation = {
        type: 'Point',
        coordinates: [currentLocation.lng, currentLocation.lat],
        address: currentLocation.address || 'Current Location',
      };
    }
    if (Array.isArray(savedLocations)) {
      updates.savedLocations = savedLocations.slice(0, 6);
    }

    const updated = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true, runValidators: true })
      .select('-passwordHash');
    return res.json({ success: true, message: 'Profile updated.', profile: updated });
  } catch (err) {
    next(err);
  }
};

exports.getBookings = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const type = req.query.type || 'all';

    let rides = [];
    let buses = [];
    let totalRides = 0;
    let totalBuses = 0;

    if (type === 'all' || type === 'ride') {
      [rides, totalRides] = await Promise.all([
        RideBooking.find({ riderId: req.user._id })
          .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
          .populate('vehicleId')
          .sort({ createdAt: -1 })
          .skip(type === 'ride' ? skip : 0)
          .limit(type === 'ride' ? limit : 25),
        RideBooking.countDocuments({ riderId: req.user._id }),
      ]);
    }

    if (type === 'all' || type === 'bus') {
      [buses, totalBuses] = await Promise.all([
        BusBooking.find({ userId: req.user._id })
          .populate('operatorId', 'operatorName phone email')
          .populate('busId', 'busName busNumber busType amenities')
          .populate('routeId', 'routeName originCity destinationCity distanceKm estimatedDurationMin')
          .populate('scheduleId', 'journeyDate departureTime arrivalTime cancellationPolicy')
          .sort({ createdAt: -1 })
          .skip(type === 'bus' ? skip : 0)
          .limit(type === 'bus' ? limit : 25),
        BusBooking.countDocuments({ userId: req.user._id }),
      ]);
    }

    return res.json({
      success: true,
      rides,
      busBookings: buses,
      pagination: { page, limit, totalRides, totalBuses },
    });
  } catch (err) {
    next(err);
  }
};

exports.getNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(40);
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, isRead: false });
    return res.json({ success: true, notifications, unreadCount });
  } catch (err) {
    next(err);
  }
};

exports.markNotificationsRead = async (req, res, next) => {
  try {
    const { notificationId } = req.body || {};
    if (notificationId) {
      await Notification.updateOne({ _id: notificationId, userId: req.user._id }, { $set: { isRead: true } });
    } else {
      await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
    }
    return res.json({ success: true, message: 'Notifications marked as read.' });
  } catch (err) {
    next(err);
  }
};

exports.createComplaint = async (req, res, next) => {
  try {
    const { bookingType, rideBookingId, busBookingId, category, subject, description, severity } = req.body;
    const complaint = await Complaint.create({
      reporterId: req.user._id,
      bookingType: bookingType || 'general',
      rideBookingId: rideBookingId || null,
      busBookingId: busBookingId || null,
      category: category || 'other',
      subject,
      description,
      severity: severity || 'medium',
    });

    await notifyAdmins({
      title: 'New Safety / Support Complaint',
      message: `${req.user.fullName} submitted: "${subject}"`,
      type: 'safety',
      relatedId: complaint._id,
    });

    return res.status(201).json({ success: true, message: 'Complaint submitted to support.', complaint });
  } catch (err) {
    next(err);
  }
};

exports.getMyComplaints = async (req, res, next) => {
  try {
    const complaints = await Complaint.find({ reporterId: req.user._id }).sort({ createdAt: -1 });
    return res.json({ success: true, complaints });
  } catch (err) {
    next(err);
  }
};

exports.submitReview = async (req, res, next) => {
  try {
    const { bookingType, bookingId, rating, comment } = req.body;
    const numRating = Math.min(5, Math.max(1, Number(rating)));

    if (bookingType === 'ride') {
      const ride = await RideBooking.findOne({ _id: bookingId, riderId: req.user._id, status: 'ride_completed' });
      if (!ride) return res.status(404).json({ success: false, message: 'Completed ride not found.' });

      const existing = await Review.findOne({ reviewerId: req.user._id, rideBookingId: ride._id });
      if (existing) return res.status(409).json({ success: false, message: 'You have already reviewed this ride.' });

      const review = await Review.create({
        bookingType: 'ride',
        rideBookingId: ride._id,
        reviewerId: req.user._id,
        driverId: ride.driverId,
        rating: numRating,
        comment: comment || '',
      });

      if (ride.driverId) {
        const stats = await Review.aggregate([
          { $match: { driverId: ride.driverId } },
          { $group: { _id: '$driverId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
        ]);
        if (stats[0]) {
          await Driver.findByIdAndUpdate(ride.driverId, {
            ratingAverage: Number(stats[0].avg.toFixed(2)),
            ratingCount: stats[0].count,
          });
        }
      }
      return res.status(201).json({ success: true, message: 'Thank you for rating your ride!', review });
    }

    return res.status(400).json({ success: false, message: 'Unsupported review booking type.' });
  } catch (err) {
    next(err);
  }
};
