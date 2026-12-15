const crypto = require('crypto');
const Schedule = require('../models/Schedule');
const Route = require('../models/Route');
const BusBooking = require('../models/BusBooking');
const BusOperator = require('../models/BusOperator');
const Payment = require('../models/Payment');
const Promotion = require('../models/Promotion');
const { validatePromoCode } = require('../services/fareService');
const { createPaymentOrder, verifySignature } = require('../services/paymentService');
const { notifyUser } = require('../services/notificationService');
const { generateCode } = require('../utils/helpers');

function buildSeatIdentifiers(bus) {
  const { rows = 8, leftCols = 2, rightCols = 2 } = bus.seatLayout || {};
  const totalCols = leftCols + rightCols;
  const colLetters = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, totalCols);
  const seats = [];
  for (let r = 1; r <= rows; r += 1) {
    for (const c of colLetters) {
      if (seats.length < bus.totalSeats) {
        seats.push(`${r}${c}`);
      }
    }
  }
  return seats;
}

function activeLocksOnly(seatLocks = []) {
  const now = new Date();
  return seatLocks.filter((l) => new Date(l.expiresAt) > now);
}

exports.getMetaCities = async (req, res, next) => {
  try {
    const routes = await Route.find({ isActive: true }).select('originCity destinationCity');
    const cities = new Set();
    routes.forEach((r) => {
      cities.add(r.originCity);
      cities.add(r.destinationCity);
    });
    return res.json({ success: true, cities: Array.from(cities).sort() });
  } catch (err) {
    next(err);
  }
};

exports.searchBuses = async (req, res, next) => {
  try {
    const {
      from = '',
      to = '',
      date = '',
      passengers = 1,
      busType = '',
      minPrice,
      maxPrice,
      departureSlot = '',
      onlyAvailable = 'true',
    } = req.query;

    const passengerCount = Math.max(1, parseInt(passengers, 10) || 1);

    const routeFilter = { isActive: true };
    if (from.trim()) routeFilter.originCity = new RegExp(from.trim(), 'i');
    if (to.trim()) routeFilter.destinationCity = new RegExp(to.trim(), 'i');

    const matchingRoutes = await Route.find(routeFilter).select('_id');
    const routeIds = matchingRoutes.map((r) => r._id);

    const scheduleFilter = {
      status: 'scheduled',
      routeId: { $in: routeIds },
    };

    if (date.trim()) {
      scheduleFilter.journeyDate = date.trim();
    } else {
      scheduleFilter.journeyDate = { $gte: new Date().toISOString().slice(0, 10) };
    }

    if (minPrice !== undefined && minPrice !== '') {
      scheduleFilter.basePrice = { ...(scheduleFilter.basePrice || {}), $gte: Number(minPrice) };
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      scheduleFilter.basePrice = { ...(scheduleFilter.basePrice || {}), $lte: Number(maxPrice) };
    }

    const schedules = await Schedule.find(scheduleFilter)
      .populate({
        path: 'operatorId',
        match: { approvalStatus: 'approved' },
        select: 'operatorName phone email approvalStatus',
      })
      .populate('busId')
      .populate('routeId')
      .sort({ journeyDate: 1, departureTime: 1 });

    const now = new Date();
    const results = schedules
      .filter((s) => s.operatorId && s.busId && s.busId.status === 'active')
      .map((s) => {
        const activeLocks = activeLocksOnly(s.seatLocks);
        const unavailableCount = new Set([
          ...(s.bookedSeats || []),
          ...activeLocks.map((l) => l.seatNumber),
        ]).size;
        const dynamicAvailable = Math.max(0, s.totalSeats - unavailableCount);
        return {
          ...s.toObject(),
          availableSeatsCount: dynamicAvailable,
          lockedSeatsCount: activeLocks.length,
        };
      })
      .filter((s) => {
        if (busType && s.busId.busType !== busType) return false;
        if (onlyAvailable === 'true' && s.availableSeatsCount < passengerCount) return false;
        if (departureSlot) {
          const hour = parseInt(String(s.departureTime).split(':')[0], 10);
          if (departureSlot === 'morning' && (hour < 5 || hour >= 12)) return false;
          if (departureSlot === 'afternoon' && (hour < 12 || hour >= 17)) return false;
          if (departureSlot === 'evening' && (hour < 17 || hour >= 21)) return false;
          if (departureSlot === 'night' && hour >= 5 && hour < 21) return false;
        }
        return true;
      });

    return res.json({ success: true, count: results.length, schedules: results, serverTime: now });
  } catch (err) {
    next(err);
  }
};

exports.getScheduleDetails = async (req, res, next) => {
  try {
    const schedule = await Schedule.findById(req.params.id)
      .populate('operatorId', 'operatorName phone email address approvalStatus')
      .populate('busId')
      .populate('routeId');

    if (!schedule) return res.status(404).json({ success: false, message: 'Bus schedule not found.' });

    const activeLocks = activeLocksOnly(schedule.seatLocks);
    const allSeats = buildSeatIdentifiers(schedule.busId);
    const lockedByOthers = activeLocks.map((l) => l.seatNumber);

    return res.json({
      success: true,
      schedule,
      seatMap: {
        allSeats,
        layout: schedule.busId.seatLayout,
        bookedSeats: schedule.bookedSeats,
        lockedSeats: lockedByOthers,
        availableSeatsCount: Math.max(
          0,
          allSeats.length - new Set([...schedule.bookedSeats, ...lockedByOthers]).size
        ),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getSeatMap = async (req, res, next) => {
  return exports.getScheduleDetails(req, res, next);
};

exports.lockSeats = async (req, res, next) => {
  try {
    const { scheduleId, seats, promoCode = '' } = req.body;
    const requestedSeats = Array.from(new Set((seats || []).map((s) => String(s).toUpperCase().trim())));

    if (requestedSeats.length === 0 || requestedSeats.length > 6) {
      return res.status(400).json({ success: false, message: 'Select between 1 and 6 seats.' });
    }

    const schedule = await Schedule.findById(scheduleId).populate('busId');
    if (!schedule || schedule.status !== 'scheduled') {
      return res.status(404).json({ success: false, message: 'Active bus schedule not found.' });
    }

    const validSeats = new Set(buildSeatIdentifiers(schedule.busId));
    for (const s of requestedSeats) {
      if (!validSeats.has(s)) {
        return res.status(400).json({ success: false, message: `Invalid seat number: ${s}` });
      }
    }

    const now = new Date();
    const lockMinutes = Number(process.env.BUS_SEAT_LOCK_MINUTES || 10);
    const expiresAt = new Date(now.getTime() + lockMinutes * 60 * 1000);
    const lockToken = crypto.randomBytes(12).toString('hex');

    // First clean expired locks and any prior locks owned by this user on this schedule
    await Schedule.updateOne(
      { _id: scheduleId },
      {
        $pull: {
          seatLocks: {
            $or: [{ expiresAt: { $lte: now } }, { userId: req.user._id }],
          },
        },
      }
    );

    // Atomic conditional lock: succeeds only if NONE of requestedSeats are booked OR actively locked
    const newLocks = requestedSeats.map((seatNumber) => ({
      seatNumber,
      userId: req.user._id,
      lockToken,
      expiresAt,
    }));

    const lockedSchedule = await Schedule.findOneAndUpdate(
      {
        _id: scheduleId,
        status: 'scheduled',
        bookedSeats: { $nin: requestedSeats },
        'seatLocks.seatNumber': { $nin: requestedSeats },
      },
      {
        $push: { seatLocks: { $each: newLocks } },
      },
      { new: true }
    );

    if (!lockedSchedule) {
      return res.status(409).json({
        success: false,
        message: 'One or more selected seats were just booked or locked by another traveler. Please select different seats.',
      });
    }

    const ticketSubtotal = schedule.basePrice * requestedSeats.length;
    const convenienceFee = Math.round(requestedSeats.length * 20);
    const promoResult = await validatePromoCode({
      code: promoCode,
      subtotal: ticketSubtotal,
      scope: 'bus',
    });
    const totalAmount = Math.max(0, ticketSubtotal + convenienceFee - promoResult.discountAmount);

    return res.json({
      success: true,
      message: `Seats ${requestedSeats.join(', ')} locked for ${lockMinutes} minutes.`,
      lockToken,
      expiresAt,
      seats: requestedSeats,
      pricing: {
        pricePerSeat: schedule.basePrice,
        seatCount: requestedSeats.length,
        ticketSubtotal,
        convenienceFee,
        discountAmount: promoResult.discountAmount,
        totalAmount,
        promoApplied: promoResult.valid ? promoCode.trim().toUpperCase() : '',
        promoMessage: promoResult.message,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.confirmBooking = async (req, res, next) => {
  try {
    const {
      scheduleId,
      lockToken,
      passengers,
      contactEmail,
      contactPhone,
      promoCode = '',
      paymentMethod = 'upi',
      paymentDetails, // optional { gatewayOrderId, gatewayPaymentId, gatewaySignature }
    } = req.body;

    if (!Array.isArray(passengers) || passengers.length === 0) {
      return res.status(400).json({ success: false, message: 'Passenger details are required.' });
    }

    const seatList = passengers.map((p) => String(p.seatNumber).toUpperCase().trim());
    const now = new Date();

    const schedule = await Schedule.findById(scheduleId)
      .populate('operatorId')
      .populate('busId')
      .populate('routeId');

    if (!schedule || schedule.status !== 'scheduled') {
      return res.status(404).json({ success: false, message: 'Bus schedule not found.' });
    }

    // Verify user holds valid non-expired lock for every seat
    const userLocks = (schedule.seatLocks || []).filter(
      (l) =>
        l.userId.toString() === req.user._id.toString() &&
        l.lockToken === lockToken &&
        new Date(l.expiresAt) > now
    );

    const lockedSeatSet = new Set(userLocks.map((l) => l.seatNumber));
    for (const s of seatList) {
      if (!lockedSeatSet.has(s)) {
        return res.status(409).json({
          success: false,
          message: `Seat lock for ${s} has expired or is invalid. Please re-select your seats.`,
        });
      }
    }

    // Server-side fare calculation
    const ticketSubtotal = schedule.basePrice * seatList.length;
    const convenienceFee = Math.round(seatList.length * 20);
    const promoResult = await validatePromoCode({
      code: promoCode,
      subtotal: ticketSubtotal,
      scope: 'bus',
    });
    const totalAmount = Math.max(0, ticketSubtotal + convenienceFee - promoResult.discountAmount);

    // Require verified payment before confirming ticket
    let verifiedPayment = null;
    if (paymentDetails?.gatewayOrderId && paymentDetails?.gatewayPaymentId && paymentDetails?.gatewaySignature) {
      const paymentDoc = await Payment.findOne({
        gatewayOrderId: paymentDetails.gatewayOrderId,
        userId: req.user._id,
      });
      if (!paymentDoc) {
        return res.status(400).json({ success: false, message: 'Payment order not found.' });
      }
      if (paymentDoc.amount !== totalAmount) {
        return res.status(400).json({ success: false, message: 'Payment amount mismatch.' });
      }
      if (!verifySignature(paymentDetails.gatewayOrderId, paymentDetails.gatewayPaymentId, paymentDetails.gatewaySignature)) {
        return res.status(400).json({ success: false, message: 'Invalid payment signature.' });
      }
      paymentDoc.gatewayPaymentId = paymentDetails.gatewayPaymentId;
      paymentDoc.gatewaySignature = paymentDetails.gatewaySignature;
      paymentDoc.status = 'successful';
      verifiedPayment = paymentDoc;
    } else {
      return res.status(402).json({
        success: false,
        message: 'Verified payment confirmation is required before confirming bus seats.',
      });
    }

    // Atomically confirm seats on Schedule: guarantees no seat can ever be sold twice
    const updatedSchedule = await Schedule.findOneAndUpdate(
      {
        _id: scheduleId,
        bookedSeats: { $nin: seatList },
        availableSeatsCount: { $gte: seatList.length },
      },
      {
        $addToSet: { bookedSeats: { $each: seatList } },
        $pull: { seatLocks: { seatNumber: { $in: seatList } } },
        $inc: { availableSeatsCount: -seatList.length },
      },
      { new: true }
    );

    if (!updatedSchedule) {
      return res.status(409).json({
        success: false,
        message: 'Selected seats are no longer available.',
      });
    }

    if (promoResult.valid && promoResult.promo) {
      await Promotion.findByIdAndUpdate(promoResult.promo._id, { $inc: { usedCount: 1 } });
    }

    const booking = await BusBooking.create({
      bookingReference: generateCode('RNB', 6),
      userId: req.user._id,
      scheduleId: schedule._id,
      operatorId: schedule.operatorId._id,
      busId: schedule.busId._id,
      routeId: schedule.routeId._id,
      seats: seatList,
      passengers: passengers.map((p) => ({
        name: p.name.trim(),
        age: Number(p.age),
        gender: p.gender,
        seatNumber: String(p.seatNumber).toUpperCase().trim(),
      })),
      contactEmail: (contactEmail || req.user.email).toLowerCase().trim(),
      contactPhone: (contactPhone || req.user.mobile).trim(),
      pricePerSeat: schedule.basePrice,
      convenienceFee,
      discountAmount: promoResult.discountAmount,
      totalAmount,
      promoCode: promoResult.valid ? promoCode.trim().toUpperCase() : '',
      paymentStatus: 'successful',
      bookingStatus: 'confirmed',
    });

    verifiedPayment.busBookingId = booking._id;
    await verifiedPayment.save();

    await notifyUser({
      userId: req.user._id,
      role: 'rider',
      title: 'Bus Ticket Confirmed',
      message: `Ticket ${booking.bookingReference} confirmed for ${schedule.routeId.originCity} → ${schedule.routeId.destinationCity} (Seats: ${seatList.join(', ')}).`,
      type: 'bus',
      relatedId: booking._id,
    });

    if (schedule.operatorId?.userId) {
      await notifyUser({
        userId: schedule.operatorId.userId,
        role: 'operator',
        title: 'New Bus Reservation',
        message: `${seatList.length} seat(s) booked on ${schedule.busId.busName} (${booking.bookingReference}) · ₹${totalAmount}`,
        type: 'bus',
        relatedId: booking._id,
      });
    }

    const fullBooking = await BusBooking.findById(booking._id)
      .populate('operatorId', 'operatorName phone email address')
      .populate('busId', 'busName busNumber busType amenities')
      .populate('routeId')
      .populate('scheduleId', 'journeyDate departureTime arrivalTime cancellationPolicy');

    return res.status(201).json({
      success: true,
      message: 'Bus ticket reservation confirmed!',
      booking: fullBooking,
      payment: verifiedPayment,
    });
  } catch (err) {
    next(err);
  }
};

exports.getBooking = async (req, res, next) => {
  try {
    const booking = await BusBooking.findById(req.params.id)
      .populate('userId', 'fullName email mobile')
      .populate('operatorId', 'operatorName phone email address userId')
      .populate('busId', 'busName busNumber busType amenities')
      .populate('routeId')
      .populate('scheduleId', 'journeyDate departureTime arrivalTime cancellationPolicy');

    if (!booking) return res.status(404).json({ success: false, message: 'Bus booking not found.' });

    const isOwner = booking.userId._id.toString() === req.user._id.toString();
    const isOperatorOwner = booking.operatorId?.userId?.toString() === req.user._id.toString();
    if (!isOwner && !isOperatorOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const payment = await Payment.findOne({ busBookingId: booking._id });
    return res.json({ success: true, booking, payment });
  } catch (err) {
    next(err);
  }
};

exports.cancelBooking = async (req, res, next) => {
  try {
    const booking = await BusBooking.findById(req.params.id)
      .populate('scheduleId')
      .populate('operatorId', 'userId operatorName');

    if (!booking) return res.status(404).json({ success: false, message: 'Bus booking not found.' });

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isOperatorOwner = booking.operatorId?.userId?.toString() === req.user._id.toString();
    if (!isOwner && !isOperatorOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this booking.' });
    }

    if (booking.bookingStatus === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Booking is already cancelled.' });
    }

    const policy = booking.scheduleId?.cancellationPolicy || { refundableBeforeHours: 6, refundPercent: 80 };
    const journeyDateTime = new Date(`${booking.scheduleId.journeyDate}T${booking.scheduleId.departureTime}:00`);
    const hoursRemaining = (journeyDateTime.getTime() - Date.now()) / (1000 * 60 * 60);

    let refundPercent = policy.refundPercent;
    if (hoursRemaining < 0) {
      return res.status(400).json({ success: false, message: 'Cannot cancel a bus after departure time.' });
    }
    if (hoursRemaining < policy.refundableBeforeHours) {
      refundPercent = Math.min(50, policy.refundPercent);
    }

    const refundAmount = Math.round((booking.totalAmount * refundPercent) / 100);

    await Schedule.findByIdAndUpdate(booking.scheduleId._id, {
      $pullAll: { bookedSeats: booking.seats },
      $inc: { availableSeatsCount: booking.seats.length },
    });

    booking.bookingStatus = 'cancelled';
    booking.paymentStatus = refundAmount > 0 ? 'refunded' : booking.paymentStatus;
    booking.cancellationReason = req.body.reason || 'Cancelled by passenger';
    booking.refundAmount = refundAmount;
    booking.cancelledAt = new Date();
    await booking.save();

    if (refundAmount > 0) {
      await Payment.updateOne(
        { busBookingId: booking._id, status: 'successful' },
        {
          $set: {
            status: 'refunded',
            refundAmount,
            refundId: generateCode('RFD', 8),
            refundedAt: new Date(),
          },
        }
      );
    }

    await notifyUser({
      userId: booking.userId,
      role: 'rider',
      title: 'Bus Ticket Cancelled',
      message: `Booking ${booking.bookingReference} cancelled. Refund of ₹${refundAmount} (${refundPercent}%) initiated.`,
      type: 'bus',
      relatedId: booking._id,
    });

    if (booking.operatorId?.userId) {
      await notifyUser({
        userId: booking.operatorId.userId,
        role: 'operator',
        title: 'Bus Booking Cancelled',
        message: `Reservation ${booking.bookingReference} (${booking.seats.join(', ')}) was cancelled.`,
        type: 'bus',
        relatedId: booking._id,
      });
    }

    return res.json({
      success: true,
      message: `Booking cancelled. Refund of ₹${refundAmount} processed.`,
      booking,
    });
  } catch (err) {
    next(err);
  }
};
