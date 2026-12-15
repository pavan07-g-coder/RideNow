const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Driver = require('../models/Driver');
const RideBooking = require('../models/RideBooking');
const { setSocketIO } = require('../services/notificationService');

function initSockets(io) {
  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : null);

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id role fullName status');
      if (!user || user.status === 'suspended') {
        return next(new Error('Account unauthorized'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${socket.user._id.toString()}`;
    socket.join(userRoom);

    socket.on('ride:join', async (rideId) => {
      try {
        if (!rideId) return;
        const ride = await RideBooking.findById(rideId).select('riderId driverId');
        if (!ride) return;

        const isRider = ride.riderId.toString() === socket.user._id.toString();
        let isDriver = false;
        if (socket.user.role === 'driver') {
          const drv = await Driver.findOne({ userId: socket.user._id }).select('_id');
          isDriver = Boolean(drv && ride.driverId && ride.driverId.toString() === drv._id.toString());
        }

        if (isRider || isDriver || socket.user.role === 'admin') {
          socket.join(`ride:${rideId}`);
        }
      } catch (err) {
        console.error('[Socket] ride:join error:', err.message);
      }
    });

    socket.on('ride:leave', (rideId) => {
      if (rideId) socket.leave(`ride:${rideId}`);
    });
  });
}

module.exports = { initSockets };
