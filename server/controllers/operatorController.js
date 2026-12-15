const bcrypt = require('bcryptjs');
const User = require('../models/User');
const BusOperator = require('../models/BusOperator');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const BusBooking = require('../models/BusBooking');
const { signToken } = require('../middleware/auth');
const { notifyAdmins } = require('../services/notificationService');

async function getOperatorForUser(userId) {
  return BusOperator.findOne({ userId });
}

function ensureApprovedOperator(operator, res) {
  if (!operator) {
    res.status(404).json({ success: false, message: 'Bus operator profile not found.' });
    return false;
  }
  if (operator.approvalStatus !== 'approved') {
    res.status(403).json({
      success: false,
      message: `Operator account is "${operator.approvalStatus}". Administrator approval is required to manage buses and schedules.`,
    });
    return false;
  }
  return true;
}

exports.registerOperator = async (req, res, next) => {
  try {
    const {
      operatorName,
      contactPerson,
      email,
      phone,
      password,
      address,
      businessIdNumber,
    } = req.body;

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { mobile: phone.trim() }],
    });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email or phone number already registered.' });
    }

    const existingBiz = await BusOperator.findOne({ businessIdNumber: businessIdNumber.toUpperCase().trim() });
    if (existingBiz) {
      return res.status(409).json({ success: false, message: 'Business ID number already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName: contactPerson.trim(),
      email: normalizedEmail,
      mobile: phone.trim(),
      passwordHash,
      role: 'operator',
      status: 'active',
    });

    const registrationDocUrl = req.file ? `/uploads/${req.file.filename}` : '';
    const operator = await BusOperator.create({
      userId: user._id,
      operatorName: operatorName.trim(),
      contactPerson: contactPerson.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      address: address.trim(),
      businessIdNumber: businessIdNumber.toUpperCase().trim(),
      registrationDocUrl,
      approvalStatus: 'pending',
    });

    await notifyAdmins({
      title: 'New Bus Operator Registration',
      message: `${operatorName} (${businessIdNumber.toUpperCase()}) requested operator approval.`,
      type: 'approval',
      relatedId: operator._id,
    });

    const token = signToken(user);
    const userObj = user.toObject();
    delete userObj.passwordHash;
    userObj.operatorProfile = operator;

    return res.status(201).json({
      success: true,
      message: 'Bus operator registration submitted. Pending administrator approval.',
      token,
      user: userObj,
    });
  } catch (err) {
    next(err);
  }
};

exports.getDashboard = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!operator) return res.status(404).json({ success: false, message: 'Operator profile not found.' });

    const [buses, routes, schedules, bookings] = await Promise.all([
      Bus.find({ operatorId: operator._id }).sort({ createdAt: -1 }),
      Route.find({ operatorId: operator._id }).sort({ createdAt: -1 }),
      Schedule.find({ operatorId: operator._id })
        .populate('busId', 'busName busNumber busType')
        .populate('routeId', 'routeName originCity destinationCity')
        .sort({ journeyDate: 1, departureTime: 1 }),
      BusBooking.find({ operatorId: operator._id })
        .populate('userId', 'fullName email mobile')
        .populate('busId', 'busName busNumber')
        .populate('routeId', 'originCity destinationCity')
        .populate('scheduleId', 'journeyDate departureTime')
        .sort({ createdAt: -1 })
        .limit(50),
    ]);

    const activeSchedules = schedules.filter((s) => s.status === 'scheduled');
    const availableSeats = activeSchedules.reduce((sum, s) => sum + (s.availableSeatsCount || 0), 0);
    const confirmedBookings = bookings.filter((b) => b.bookingStatus === 'confirmed');
    const revenue = confirmedBookings.reduce((sum, b) => sum + (b.totalAmount || 0), 0);

    return res.json({
      success: true,
      operator,
      stats: {
        totalBuses: buses.length,
        activeSchedules: activeSchedules.length,
        totalBookings: confirmedBookings.length,
        availableSeats,
        revenue,
      },
      buses,
      routes,
      schedules,
      bookings,
    });
  } catch (err) {
    next(err);
  }
};

exports.createBus = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const { busName, busNumber, busType, totalSeats, amenities, rows, leftCols, rightCols, deckType } = req.body;
    const seatsCount = Number(totalSeats) || 32;
    const computedRows = Number(rows) || Math.ceil(seatsCount / ((Number(leftCols) || 2) + (Number(rightCols) || 2)));
    const photoUrls = req.files?.length ? req.files.map((f) => `/uploads/${f.filename}`) : [];

    const bus = await Bus.create({
      operatorId: operator._id,
      busName: busName.trim(),
      busNumber: busNumber.toUpperCase().trim(),
      busType,
      totalSeats: seatsCount,
      seatLayout: {
        rows: computedRows,
        leftCols: Number(leftCols) || (busType === 'AC Sleeper' ? 1 : 2),
        rightCols: Number(rightCols) || 2,
        deckType: deckType || (busType === 'AC Sleeper' ? 'sleeper' : 'single'),
      },
      amenities: Array.isArray(amenities)
        ? amenities
        : String(amenities || 'AC,Wi-Fi,USB Charging')
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean),
      photoUrls,
    });

    return res.status(201).json({ success: true, message: 'Bus added to your fleet.', bus });
  } catch (err) {
    next(err);
  }
};

exports.updateBus = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const bus = await Bus.findOne({ _id: req.params.id, operatorId: operator._id });
    if (!bus) return res.status(404).json({ success: false, message: 'Bus not found in your fleet.' });

    const { busName, busType, status, amenities } = req.body;
    if (busName) bus.busName = busName.trim();
    if (busType) bus.busType = busType;
    if (status) bus.status = status;
    if (amenities) {
      bus.amenities = Array.isArray(amenities)
        ? amenities
        : String(amenities).split(',').map((s) => s.trim()).filter(Boolean);
    }
    await bus.save();
    return res.json({ success: true, message: 'Bus updated.', bus });
  } catch (err) {
    next(err);
  }
};

exports.deleteBus = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const activeSchedule = await Schedule.findOne({
      busId: req.params.id,
      operatorId: operator._id,
      status: 'scheduled',
    });
    if (activeSchedule) {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove a bus with active scheduled journeys. Mark it inactive or cancel schedules first.',
      });
    }

    const deleted = await Bus.findOneAndDelete({ _id: req.params.id, operatorId: operator._id });
    if (!deleted) return res.status(404).json({ success: false, message: 'Bus not found.' });
    return res.json({ success: true, message: 'Bus removed from fleet.' });
  } catch (err) {
    next(err);
  }
};

exports.createRoute = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const { routeName, originCity, destinationCity, intermediateStops, distanceKm, estimatedDurationMin } = req.body;
    const route = await Route.create({
      operatorId: operator._id,
      routeName: routeName || `${originCity.trim()} → ${destinationCity.trim()}`,
      originCity: originCity.trim(),
      destinationCity: destinationCity.trim(),
      intermediateStops: Array.isArray(intermediateStops) ? intermediateStops : [],
      distanceKm: Number(distanceKm),
      estimatedDurationMin: Number(estimatedDurationMin) || Math.round(Number(distanceKm) * 1.15),
    });

    return res.status(201).json({ success: true, message: 'Route created.', route });
  } catch (err) {
    next(err);
  }
};

exports.createSchedule = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const { busId, routeId, journeyDate, departureTime, arrivalTime, basePrice, refundableBeforeHours, refundPercent } =
      req.body;

    const [bus, route] = await Promise.all([
      Bus.findOne({ _id: busId, operatorId: operator._id }),
      Route.findOne({ _id: routeId, operatorId: operator._id }),
    ]);

    if (!bus) return res.status(404).json({ success: false, message: 'Selected bus not found in your fleet.' });
    if (!route) return res.status(404).json({ success: false, message: 'Selected route not found.' });

    const schedule = await Schedule.create({
      operatorId: operator._id,
      busId: bus._id,
      routeId: route._id,
      journeyDate,
      departureTime,
      arrivalTime,
      basePrice: Number(basePrice),
      totalSeats: bus.totalSeats,
      availableSeatsCount: bus.totalSeats,
      bookedSeats: [],
      seatLocks: [],
      cancellationPolicy: {
        refundableBeforeHours: Number(refundableBeforeHours) || 6,
        refundPercent: Number(refundPercent) || 80,
      },
    });

    const populated = await Schedule.findById(schedule._id)
      .populate('busId', 'busName busNumber busType')
      .populate('routeId', 'routeName originCity destinationCity');

    return res.status(201).json({ success: true, message: 'Schedule published.', schedule: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateSchedule = async (req, res, next) => {
  try {
    const operator = await getOperatorForUser(req.user._id);
    if (!ensureApprovedOperator(operator, res)) return;

    const schedule = await Schedule.findOne({ _id: req.params.id, operatorId: operator._id });
    if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });

    const { basePrice, departureTime, arrivalTime, status } = req.body;
    if (basePrice !== undefined) schedule.basePrice = Number(basePrice);
    if (departureTime) schedule.departureTime = departureTime;
    if (arrivalTime) schedule.arrivalTime = arrivalTime;
    if (status) schedule.status = status;
    await schedule.save();

    return res.json({ success: true, message: 'Schedule updated.', schedule });
  } catch (err) {
    next(err);
  }
};
