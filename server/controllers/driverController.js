const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const RideBooking = require('../models/RideBooking');
const RideLocation = require('../models/RideLocation');
const Payment = require('../models/Payment');
const { signToken } = require('../middleware/auth');
const { notifyAdmins, notifyUser, getSocketIO } = require('../services/notificationService');
const { findAndAssignBestDriver, clearOfferTimer } = require('../services/driverMatchingService');

exports.registerDriver = async (req, res, next) => {
  try {
    const {
      fullName,
      email,
      mobile,
      password,
      address,
      licenceNumber,
      licenceExpiryDate,
      vehicleType,
      registrationNumber,
      vehicleModel,
      vehicleCapacity,
      vehicleColor,
    } = req.body;

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { mobile: mobile.trim() }],
    });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email or mobile number already registered.' });
    }

    const existingLicence = await Driver.findOne({ licenceNumber: licenceNumber.toUpperCase().trim() });
    if (existingLicence) {
      return res.status(409).json({ success: false, message: 'Driving licence number already registered.' });
    }

    const existingVehicle = await Vehicle.findOne({ registrationNumber: registrationNumber.toUpperCase().trim() });
    if (existingVehicle) {
      return res.status(409).json({ success: false, message: 'Vehicle registration number already registered.' });
    }

    const files = req.files || {};
    const profilePhotoUrl = files.profilePhoto?.[0] ? `/uploads/${files.profilePhoto[0].filename}` : '';
    const licenceDocumentUrl = files.licenceDocument?.[0]
      ? `/uploads/${files.licenceDocument[0].filename}`
      : req.body.licenceDocumentUrl || '/uploads/pending-verification.pdf';
    const vehiclePhotoUrl = files.vehiclePhoto?.[0] ? `/uploads/${files.vehiclePhoto[0].filename}` : '';

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      mobile: mobile.trim(),
      passwordHash,
      role: 'driver',
      status: 'active',
      profilePhoto: profilePhotoUrl,
    });

    const driver = await Driver.create({
      userId: user._id,
      address: address.trim(),
      profilePhoto: profilePhotoUrl,
      licenceNumber: licenceNumber.toUpperCase().trim(),
      licenceDocumentUrl,
      licenceExpiryDate: new Date(licenceExpiryDate),
      approvalStatus: 'pending',
      isOnline: false,
      isAvailable: false,
    });

    const defaultCapacity = vehicleType === 'bike' ? 1 : vehicleType === 'auto' ? 3 : 4;
    const vehicle = await Vehicle.create({
      driverId: driver._id,
      ownerUserId: user._id,
      category: vehicleType,
      registrationNumber: registrationNumber.toUpperCase().trim(),
      model: vehicleModel.trim(),
      photoUrl: vehiclePhotoUrl,
      capacity: Number(vehicleCapacity) || defaultCapacity,
      color: vehicleColor || 'Standard',
      status: 'active',
    });

    await notifyAdmins({
      title: 'New Driver Registration',
      message: `${fullName} applied as a ${vehicleType.toUpperCase()} driver (${vehicle.registrationNumber}).`,
      type: 'approval',
      relatedId: driver._id,
    });

    const token = signToken(user);
    const userObj = user.toObject();
    delete userObj.passwordHash;
    userObj.driverProfile = driver;
    userObj.vehicleProfile = vehicle;

    return res.status(201).json({
      success: true,
      message: 'Driver registration submitted. Your account is pending administrator approval.',
      token,
      user: userObj,
    });
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id }).populate('userId', '-passwordHash');
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });
    const vehicle = await Vehicle.findOne({ driverId: driver._id });
    return res.json({ success: true, driver, vehicle });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    const { fullName, mobile, address, vehicleModel, vehicleColor, vehicleCapacity } = req.body;
    if (fullName || mobile) {
      await User.findByIdAndUpdate(req.user._id, {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(mobile ? { mobile: mobile.trim() } : {}),
      });
    }
    if (address) driver.address = address.trim();
    await driver.save();

    const vehicle = await Vehicle.findOne({ driverId: driver._id });
    if (vehicle) {
      if (vehicleModel) vehicle.model = vehicleModel.trim();
      if (vehicleColor) vehicle.color = vehicleColor.trim();
      if (vehicleCapacity) vehicle.capacity = Number(vehicleCapacity);
      await vehicle.save();
    }

    const updatedDriver = await Driver.findById(driver._id).populate('userId', '-passwordHash');
    return res.json({ success: true, message: 'Driver profile updated.', driver: updatedDriver, vehicle });
  } catch (err) {
    next(err);
  }
};

exports.updateAvailability = async (req, res, next) => {
  try {
    const { isOnline, lat, lng, address } = req.body;
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    if (driver.approvalStatus !== 'approved') {
      return res.status(403).json({
        success: false,
        message: `Cannot go online. Current driver status is "${driver.approvalStatus}".`,
      });
    }

    if (typeof isOnline === 'boolean') {
      if (!isOnline && driver.activeRideId) {
        return res.status(400).json({
          success: false,
          message: 'Complete or cancel your active ride before going offline.',
        });
      }
      driver.isOnline = isOnline;
      driver.isAvailable = isOnline && !driver.activeRideId;
    }

    if (typeof lat === 'number' && typeof lng === 'number') {
      driver.currentLocation = {
        type: 'Point',
        coordinates: [lng, lat],
        address: address || driver.currentLocation?.address || 'Live GPS Position',
        updatedAt: new Date(),
      };
    }

    await driver.save();
    return res.json({ success: true, message: `Driver is now ${driver.isOnline ? 'Online' : 'Offline'}.`, driver });
  } catch (err) {
    next(err);
  }
};

exports.getRequests = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    if (driver.approvalStatus !== 'approved') {
      return res.json({
        success: true,
        approvalStatus: driver.approvalStatus,
        incomingRequests: [],
        activeRide: null,
      });
    }

    const incomingRequests = await RideBooking.find({
      status: 'driver_assigned',
      currentOfferDriverId: driver._id,
    })
      .populate('riderId', 'fullName mobile profilePhoto')
      .populate('vehicleId')
      .sort({ createdAt: -1 });

    const activeRide = driver.activeRideId
      ? await RideBooking.findById(driver.activeRideId)
          .populate('riderId', 'fullName mobile profilePhoto')
          .populate('vehicleId')
      : null;

    return res.json({
      success: true,
      approvalStatus: driver.approvalStatus,
      incomingRequests,
      activeRide,
    });
  } catch (err) {
    next(err);
  }
};

exports.acceptRequest = async (req, res, next) => {
  try {
    const rideId = req.params.id;
    const driver = await Driver.findOne({ userId: req.user._id }).populate('userId', 'fullName mobile');
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    if (driver.approvalStatus !== 'approved') {
      return res.status(403).json({ success: false, message: 'Only approved drivers can accept rides.' });
    }

    // Atomically lock the driver to prevent accepting multiple active rides concurrently
    const lockedDriver = await Driver.findOneAndUpdate(
      {
        _id: driver._id,
        approvalStatus: 'approved',
        isOnline: true,
        isAvailable: true,
        activeRideId: null,
      },
      {
        $set: { isAvailable: false, activeRideId: rideId },
      },
      { new: true }
    );

    if (!lockedDriver) {
      return res.status(409).json({
        success: false,
        message: 'You must be online without another active ride to accept this request.',
      });
    }

    const updatedRide = await RideBooking.findOneAndUpdate(
      {
        _id: rideId,
        status: 'driver_assigned',
        currentOfferDriverId: driver._id,
      },
      {
        $set: {
          status: 'driver_accepted',
          driverId: driver._id,
          offerExpiresAt: null,
        },
      },
      { new: true }
    )
      .populate('riderId', 'fullName mobile profilePhoto')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
      .populate('vehicleId');

    if (!updatedRide) {
      // Rollback driver lock if offer expired or was reassigned
      await Driver.findByIdAndUpdate(driver._id, { $set: { isAvailable: true, activeRideId: null } });
      return res.status(409).json({ success: false, message: 'Ride request is no longer available.' });
    }

    clearOfferTimer(rideId);

    const io = getSocketIO();
    if (io) {
      io.to(`ride:${updatedRide._id}`).emit('ride:updated', updatedRide);
      io.to(`user:${updatedRide.riderId._id}`).emit('ride:updated', updatedRide);
    }

    await notifyUser({
      userId: updatedRide.riderId._id,
      role: 'rider',
      title: 'Driver Accepted Your Ride!',
      message: `${driver.userId.fullName} accepted your booking (${updatedRide.bookingCode}) and is on the way. Share OTP: ${updatedRide.otpCode}`,
      type: 'ride',
      relatedId: updatedRide._id,
    });

    return res.json({ success: true, message: 'Ride accepted.', ride: updatedRide });
  } catch (err) {
    next(err);
  }
};

exports.rejectRequest = async (req, res, next) => {
  try {
    const rideId = req.params.id;
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    const ride = await RideBooking.findOne({
      _id: rideId,
      status: 'driver_assigned',
      currentOfferDriverId: driver._id,
    });

    if (!ride) {
      return res.status(404).json({ success: false, message: 'Ride offer not found or already reassigned.' });
    }

    clearOfferTimer(rideId);
    ride.rejectedDriverIds.push(driver._id);
    ride.driverId = null;
    ride.vehicleId = null;
    ride.currentOfferDriverId = null;
    await ride.save();

    // Immediately try matching the next closest available driver
    await findAndAssignBestDriver(ride._id);

    return res.json({ success: true, message: 'Ride request declined. Reassigning to next available driver.' });
  } catch (err) {
    next(err);
  }
};

exports.updateRideStatus = async (req, res, next) => {
  try {
    const rideId = req.params.id;
    const { status, otpCode } = req.body;
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    const ride = await RideBooking.findOne({ _id: rideId, driverId: driver._id });
    if (!ride) return res.status(404).json({ success: false, message: 'Assigned ride not found.' });

    const allowedTransitions = {
      driver_accepted: ['driver_arriving', 'ride_started'],
      driver_arriving: ['ride_started'],
      ride_started: ['ride_completed'],
    };

    if (!allowedTransitions[ride.status] || !allowedTransitions[ride.status].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition ride from "${ride.status}" to "${status}".`,
      });
    }

    if (status === 'ride_started') {
      if (otpCode && String(otpCode).trim() !== ride.otpCode) {
        return res.status(400).json({ success: false, message: 'Incorrect ride start OTP.' });
      }
      ride.startedAt = new Date();
    }

    if (status === 'ride_completed') {
      ride.completedAt = new Date();
      // Driver cannot modify fare independently; uses backend-calculated fareBreakdown
      const earned = ride.fareBreakdown.driverEarnings || Math.round(ride.fareBreakdown.totalFare * 0.82);

      await Driver.findByIdAndUpdate(driver._id, {
        $set: { isAvailable: driver.isOnline, activeRideId: null },
        $inc: { totalEarnings: earned, completedRidesCount: 1 },
      });

      if (ride.paymentMethod === 'cash') {
        ride.paymentStatus = 'successful';
      }
    }

    ride.status = status;
    await ride.save();

    const populated = await RideBooking.findById(ride._id)
      .populate('riderId', 'fullName mobile profilePhoto')
      .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
      .populate('vehicleId');

    const io = getSocketIO();
    if (io) {
      io.to(`ride:${ride._id}`).emit('ride:updated', populated);
      io.to(`user:${ride.riderId}`).emit('ride:updated', populated);
    }

    const statusTitles = {
      driver_arriving: 'Driver Arriving at Pickup',
      ride_started: 'Ride Started',
      ride_completed: 'Ride Completed',
    };
    const statusMsgs = {
      driver_arriving: 'Your driver has arrived near your pickup location.',
      ride_started: `Your trip to ${ride.destination.address} is underway.`,
      ride_completed: `Trip completed! Total fare: ₹${ride.fareBreakdown.totalFare}.`,
    };

    await notifyUser({
      userId: ride.riderId,
      role: 'rider',
      title: statusTitles[status],
      message: statusMsgs[status],
      type: 'ride',
      relatedId: ride._id,
    });

    if (status === 'ride_completed') {
      await notifyUser({
        userId: req.user._id,
        role: 'driver',
        title: 'Earnings Updated',
        message: `You earned ₹${ride.fareBreakdown.driverEarnings} for ride ${ride.bookingCode}.`,
        type: 'payment',
        relatedId: ride._id,
      });
    }

    return res.json({ success: true, message: `Ride status updated to ${status}.`, ride: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateLiveLocation = async (req, res, next) => {
  try {
    const { lat, lng, heading = 0, speedKmh = 30 } = req.body;
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    driver.currentLocation = {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
      address: driver.currentLocation?.address || 'On Trip',
      updatedAt: new Date(),
    };
    await driver.save();

    if (driver.activeRideId) {
      await RideLocation.create({
        rideId: driver.activeRideId,
        driverId: driver._id,
        lat: Number(lat),
        lng: Number(lng),
        heading: Number(heading),
        speedKmh: Number(speedKmh),
      });

      const io = getSocketIO();
      if (io) {
        io.to(`ride:${driver.activeRideId}`).emit('ride:location', {
          rideId: driver.activeRideId,
          lat: Number(lat),
          lng: Number(lng),
          heading: Number(heading),
          speedKmh: Number(speedKmh),
          updatedAt: new Date(),
        });
      }
    }

    return res.json({ success: true, location: { lat, lng } });
  } catch (err) {
    next(err);
  }
};

exports.getHistoryAndEarnings = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) return res.status(404).json({ success: false, message: 'Driver profile not found.' });

    const rides = await RideBooking.find({ driverId: driver._id })
      .populate('riderId', 'fullName mobile')
      .populate('vehicleId', 'category registrationNumber model')
      .sort({ createdAt: -1 })
      .limit(50);

    const completedRides = rides.filter((r) => r.status === 'ride_completed');

    return res.json({
      success: true,
      summary: {
        totalEarnings: driver.totalEarnings,
        completedRidesCount: driver.completedRidesCount,
        ratingAverage: driver.ratingAverage,
        approvalStatus: driver.approvalStatus,
      },
      rides,
      completedCountInPage: completedRides.length,
    });
  } catch (err) {
    next(err);
  }
};
