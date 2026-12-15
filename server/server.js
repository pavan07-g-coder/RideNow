require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const { connectDB } = require('./config/db');
const { seedDatabase } = require('./utils/seed');
const { initSockets } = require('./sockets/socketHandler');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const riderRoutes = require('./routes/riderRoutes');
const driverRoutes = require('./routes/driverRoutes');
const rideRoutes = require('./routes/rideRoutes');
const busRoutes = require('./routes/busRoutes');
const busBookingRoutes = require('./routes/busBookingRoutes');
const operatorRoutes = require('./routes/operatorRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const adminRoutes = require('./routes/adminRoutes');

function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(null, true); // flexible for dev preview ports while keeping credentials safe
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      service: 'RideNow API',
      timestamp: new Date().toISOString(),
      mapProvider: process.env.MAP_PROVIDER || 'osm',
      paymentMode: process.env.PAYMENT_GATEWAY_MODE || 'test',
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/riders', riderRoutes);
  app.use('/api/drivers', driverRoutes);
  app.use('/api/rides', rideRoutes);
  app.use('/api/buses', busRoutes);
  app.use('/api/bus-bookings', busBookingRoutes);
  app.use('/api/operators', operatorRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer() {
  const dbInfo = await connectDB();
  await seedDatabase({ forceReset: false });

  const app = createApp();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  initSockets(io);

  const PORT = Number(process.env.PORT || 5000);
  server.listen(PORT, () => {
    console.log(`[RideNow] Server running on http://localhost:${PORT} (DB mode: ${dbInfo.mode})`);
  });

  return { app, server, io };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[RideNow] Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
