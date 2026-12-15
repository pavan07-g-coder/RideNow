const Payment = require('../models/Payment');
const RideBooking = require('../models/RideBooking');
const BusBooking = require('../models/BusBooking');
const Schedule = require('../models/Schedule');
const { createPaymentOrder, verifySignature, signPayload } = require('../services/paymentService');
const { validatePromoCode } = require('../services/fareService');
const { notifyUser, getSocketIO } = require('../services/notificationService');

exports.createOrder = async (req, res, next) => {
  try {
    const { bookingType, bookingId, scheduleId, seats, promoCode = '', method = 'upi' } = req.body;

    if (bookingType === 'ride') {
      const ride = await RideBooking.findOne({ _id: bookingId, riderId: req.user._id });
      if (!ride) return res.status(404).json({ success: false, message: 'Ride booking not found.' });
      if (ride.paymentStatus === 'successful') {
        return res.status(400).json({ success: false, message: 'Ride is already paid.' });
      }

      const order = await createPaymentOrder({
        userId: req.user._id,
        bookingType: 'ride',
        bookingId: ride._id,
        amount: ride.fareBreakdown.totalFare,
        method,
        metadata: { bookingCode: ride.bookingCode },
      });

      return res.status(201).json({ success: true, ...order });
    }

    if (bookingType === 'bus') {
      const schedule = await Schedule.findById(scheduleId);
      if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });
      const seatCount = Array.isArray(seats) ? seats.length : 0;
      if (seatCount < 1) return res.status(400).json({ success: false, message: 'Seats are required.' });

      const ticketSubtotal = schedule.basePrice * seatCount;
      const convenienceFee = Math.round(seatCount * 20);
      const promoResult = await validatePromoCode({ code: promoCode, subtotal: ticketSubtotal, scope: 'bus' });
      const totalAmount = Math.max(0, ticketSubtotal + convenienceFee - promoResult.discountAmount);

      const order = await createPaymentOrder({
        userId: req.user._id,
        bookingType: 'bus',
        bookingId: null,
        amount: totalAmount,
        method,
        metadata: { scheduleId, seats },
      });

      return res.status(201).json({ success: true, ...order });
    }

    return res.status(400).json({ success: false, message: 'Invalid bookingType. Use "ride" or "bus".' });
  } catch (err) {
    next(err);
  }
};

exports.verifyPayment = async (req, res, next) => {
  try {
    const { gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;
    const payment = await Payment.findOne({ gatewayOrderId, userId: req.user._id });
    if (!payment) return res.status(404).json({ success: false, message: 'Payment order not found.' });

    if (!verifySignature(gatewayOrderId, gatewayPaymentId, gatewaySignature)) {
      payment.status = 'failed';
      await payment.save();
      return res.status(400).json({ success: false, message: 'Payment signature verification failed.' });
    }

    payment.gatewayPaymentId = gatewayPaymentId;
    payment.gatewaySignature = gatewaySignature;
    payment.status = 'successful';
    await payment.save();

    if (payment.bookingType === 'ride' && payment.rideBookingId) {
      const ride = await RideBooking.findByIdAndUpdate(
        payment.rideBookingId,
        { $set: { paymentStatus: 'successful', paymentMethod: payment.method } },
        { new: true }
      );
      if (ride) {
        const io = getSocketIO();
        if (io) io.to(`ride:${ride._id}`).emit('ride:payment_updated', { rideId: ride._id, paymentStatus: 'successful' });

        await notifyUser({
          userId: req.user._id,
          role: 'rider',
          title: 'Payment Successful',
          message: `Payment of ₹${payment.amount} received for ride ${ride.bookingCode} (${payment.transactionId}).`,
          type: 'payment',
          relatedId: ride._id,
        });
      }
    }

    return res.json({
      success: true,
      message: 'Payment verified successfully.',
      payment,
    });
  } catch (err) {
    next(err);
  }
};

exports.handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-ridenow-signature'];
    const rawBody = JSON.stringify(req.body || {});
    const expected = signPayload(rawBody);
    if (!signature || signature !== expected) {
      return res.status(401).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const { event, gatewayOrderId, gatewayPaymentId } = req.body;
    const payment = await Payment.findOne({ gatewayOrderId });
    if (!payment) return res.status(404).json({ success: false, message: 'Order not found.' });

    if (event === 'payment.captured' && payment.status !== 'successful') {
      payment.status = 'successful';
      payment.gatewayPaymentId = gatewayPaymentId || payment.gatewayPaymentId;
      await payment.save();

      if (payment.rideBookingId) {
        await RideBooking.findByIdAndUpdate(payment.rideBookingId, { $set: { paymentStatus: 'successful' } });
      }
      if (payment.busBookingId) {
        await BusBooking.findByIdAndUpdate(payment.busBookingId, { $set: { paymentStatus: 'successful' } });
      }
    } else if (event === 'payment.failed') {
      payment.status = 'failed';
      await payment.save();
    }

    return res.json({ success: true, received: true });
  } catch (err) {
    next(err);
  }
};

exports.getInvoice = async (req, res, next) => {
  try {
    const { bookingType, bookingId } = req.params;
    const query =
      bookingType === 'ride' ? { rideBookingId: bookingId } : { busBookingId: bookingId };

    const payment = await Payment.findOne(query).populate('userId', 'fullName email mobile');
    if (!payment) {
      // Fallback invoice view for cash rides or pending payments
      if (bookingType === 'ride') {
        const ride = await RideBooking.findById(bookingId)
          .populate('riderId', 'fullName email mobile')
          .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName' } })
          .populate('vehicleId', 'category registrationNumber model');
        if (!ride) return res.status(404).json({ success: false, message: 'Ride not found.' });
        if (ride.riderId._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
          return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
        return res.json({ success: true, payment: null, booking: ride });
      }
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    if (payment.userId._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden.' });
    }

    const booking =
      bookingType === 'ride'
        ? await RideBooking.findById(bookingId)
            .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName' } })
            .populate('vehicleId', 'category registrationNumber model')
        : await BusBooking.findById(bookingId)
            .populate('operatorId', 'operatorName phone address')
            .populate('busId', 'busName busNumber busType')
            .populate('routeId', 'routeName originCity destinationCity')
            .populate('scheduleId', 'journeyDate departureTime arrivalTime');

    return res.json({ success: true, payment, booking });
  } catch (err) {
    next(err);
  }
};
