require('dotenv').config();
const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../config/db');
const {
  User,
  Driver,
  Vehicle,
  RideBooking,
  BusOperator,
  Bus,
  Route,
  Schedule,
  BusBooking,
  Payment,
  Notification,
  Promotion,
  PricingRule,
  Complaint,
} = require('../models');
const { DEFAULT_PRICING_RULES } = require('../services/fareService');

function formatDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seedDatabase({ forceReset = false } = {}) {
  if (!forceReset) {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      console.log('[Seed] Database already contains data. Skipping seed.');
      return { seeded: false };
    }
  } else {
    await Promise.all([
      User.deleteMany({}),
      Driver.deleteMany({}),
      Vehicle.deleteMany({}),
      RideBooking.deleteMany({}),
      BusOperator.deleteMany({}),
      Bus.deleteMany({}),
      Route.deleteMany({}),
      Schedule.deleteMany({}),
      BusBooking.deleteMany({}),
      Payment.deleteMany({}),
      Notification.deleteMany({}),
      Promotion.deleteMany({}),
      PricingRule.deleteMany({}),
      Complaint.deleteMany({}),
    ]);
  }

  const passwordHash = await bcrypt.hash('RideNow@123', 10);

  // 1. Pricing Rules
  await PricingRule.insertMany(DEFAULT_PRICING_RULES);

  // 2. Users for all 4 roles
  const [adminUser, rider1, rider2, driverUser1, driverUser2, driverUser3, pendingDriverUser, opUser1, opUser2, pendingOpUser] =
    await User.insertMany([
      {
        fullName: 'Aarav Mehta (Admin)',
        email: 'admin@ridenow.com',
        mobile: '9800000001',
        passwordHash,
        role: 'admin',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.5946, 12.9716], address: 'MG Road HQ, Bengaluru' },
      },
      {
        fullName: 'Ananya Sharma',
        email: 'rider@ridenow.com',
        mobile: '9800000002',
        passwordHash,
        role: 'rider',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.6412, 12.9784], address: 'Indiranagar 100ft Road, Bengaluru' },
        savedLocations: [
          { label: 'Home', address: 'Indiranagar 100ft Road, Bengaluru', lat: 12.9784, lng: 77.6412 },
          { label: 'Work', address: 'Manyata Tech Park, Bengaluru', lat: 13.0458, lng: 77.6203 },
        ],
      },
      {
        fullName: 'Rohan Verma',
        email: 'rohan@ridenow.com',
        mobile: '9800000003',
        passwordHash,
        role: 'rider',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.6245, 12.9352], address: 'Koramangala 4th Block, Bengaluru' },
      },
      {
        fullName: 'Vikram Nair',
        email: 'driver.cab@ridenow.com',
        mobile: '9800000004',
        passwordHash,
        role: 'driver',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.6387, 12.9719], address: 'Domlur Flyover, Bengaluru' },
      },
      {
        fullName: 'Suresh Gowda',
        email: 'driver.auto@ridenow.com',
        mobile: '9800000005',
        passwordHash,
        role: 'driver',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.6309, 12.9698], address: 'HAL 2nd Stage, Bengaluru' },
      },
      {
        fullName: 'Kiran Kumar',
        email: 'driver.bike@ridenow.com',
        mobile: '9800000006',
        passwordHash,
        role: 'driver',
        status: 'active',
        currentLocation: { type: 'Point', coordinates: [77.6451, 12.9812], address: 'CMH Road, Indiranagar' },
      },
      {
        fullName: 'Deepak Patel',
        email: 'driver.pending@ridenow.com',
        mobile: '9800000007',
        passwordHash,
        role: 'driver',
        status: 'active',
      },
      {
        fullName: 'GreenLine Travels',
        email: 'operator@ridenow.com',
        mobile: '9800000008',
        passwordHash,
        role: 'operator',
        status: 'active',
      },
      {
        fullName: 'Skyway Express',
        email: 'skyway@ridenow.com',
        mobile: '9800000009',
        passwordHash,
        role: 'operator',
        status: 'active',
      },
      {
        fullName: 'MetroLink Coaches',
        email: 'operator.pending@ridenow.com',
        mobile: '9800000010',
        passwordHash,
        role: 'operator',
        status: 'active',
      },
    ]);

  // 3. Drivers & Vehicles
  const [drvCab, drvAuto, drvBike, drvPending] = await Driver.insertMany([
    {
      userId: driverUser1._id,
      address: '42 Domlur Layout, Bengaluru',
      licenceNumber: 'KA03-2021-0045123',
      licenceDocumentUrl: '/uploads/sample-licence-cab.pdf',
      licenceExpiryDate: new Date('2029-08-20'),
      approvalStatus: 'approved',
      isOnline: true,
      isAvailable: true,
      currentLocation: { type: 'Point', coordinates: [77.6387, 12.9719], address: 'Domlur, Bengaluru' },
      totalEarnings: 14850,
      completedRidesCount: 42,
      ratingAverage: 4.9,
      ratingCount: 38,
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
    },
    {
      userId: driverUser2._id,
      address: '18 HAL 2nd Stage, Bengaluru',
      licenceNumber: 'KA05-2020-0088192',
      licenceDocumentUrl: '/uploads/sample-licence-auto.pdf',
      licenceExpiryDate: new Date('2028-11-15'),
      approvalStatus: 'approved',
      isOnline: true,
      isAvailable: true,
      currentLocation: { type: 'Point', coordinates: [77.6309, 12.9698], address: 'HAL 2nd Stage, Bengaluru' },
      totalEarnings: 9240,
      completedRidesCount: 65,
      ratingAverage: 4.7,
      ratingCount: 51,
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
    },
    {
      userId: driverUser3._id,
      address: '11 CMH Road, Indiranagar, Bengaluru',
      licenceNumber: 'KA01-2022-0011942',
      licenceDocumentUrl: '/uploads/sample-licence-bike.pdf',
      licenceExpiryDate: new Date('2030-05-10'),
      approvalStatus: 'approved',
      isOnline: true,
      isAvailable: true,
      currentLocation: { type: 'Point', coordinates: [77.6451, 12.9812], address: 'CMH Road, Indiranagar' },
      totalEarnings: 6120,
      completedRidesCount: 84,
      ratingAverage: 4.85,
      ratingCount: 70,
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
    },
    {
      userId: pendingDriverUser._id,
      address: '77 BTM Layout, Bengaluru',
      licenceNumber: 'KA04-2023-0077410',
      licenceDocumentUrl: '/uploads/sample-licence-pending.pdf',
      licenceExpiryDate: new Date('2031-03-14'),
      approvalStatus: 'pending',
      isOnline: false,
      isAvailable: false,
    },
  ]);

  const [vehCab, vehAuto, vehBike] = await Vehicle.insertMany([
    {
      driverId: drvCab._id,
      ownerUserId: driverUser1._id,
      category: 'cab',
      registrationNumber: 'KA03MN4821',
      model: 'Maruti Suzuki Dzire ZXI',
      capacity: 4,
      color: 'Midnight Blue',
      status: 'active',
    },
    {
      driverId: drvAuto._id,
      ownerUserId: driverUser2._id,
      category: 'auto',
      registrationNumber: 'KA05AE9104',
      model: 'Bajaj RE Compact CNG',
      capacity: 3,
      color: 'Yellow & Green',
      status: 'active',
    },
    {
      driverId: drvBike._id,
      ownerUserId: driverUser3._id,
      category: 'bike',
      registrationNumber: 'KA01HB2298',
      model: 'TVS Raider 125',
      capacity: 1,
      color: 'Electric Blue',
      status: 'active',
    },
    {
      driverId: drvPending._id,
      ownerUserId: pendingDriverUser._id,
      category: 'cab',
      registrationNumber: 'KA04XY7712',
      model: 'Hyundai Aura SX',
      capacity: 4,
      color: 'Silver',
      status: 'active',
    },
  ]);

  // 4. Sample Completed Ride Bookings & Payments
  const completedRide = await RideBooking.create({
    bookingCode: 'RN-RIDE1001',
    riderId: rider1._id,
    driverId: drvCab._id,
    vehicleId: vehCab._id,
    vehicleCategory: 'cab',
    pickup: { address: 'Indiranagar 100ft Road, Bengaluru', lat: 12.9784, lng: 77.6412 },
    destination: { address: 'MG Road Metro Station, Bengaluru', lat: 12.9756, lng: 77.6066 },
    distanceKm: 4.8,
    estimatedDurationMin: 14,
    fareBreakdown: {
      baseFare: 50,
      distanceFare: 86,
      perKmRate: 18,
      platformFee: 15,
      surgeMultiplier: 1,
      surgeAmount: 0,
      nightSurcharge: 0,
      discountAmount: 0,
      totalFare: 151,
      driverEarnings: 121,
      currency: 'INR',
    },
    status: 'ride_completed',
    paymentStatus: 'successful',
    paymentMethod: 'upi',
    otpCode: '4821',
    startedAt: new Date(Date.now() - 86400000),
    completedAt: new Date(Date.now() - 85500000),
  });

  await Payment.create({
    transactionId: 'TXN-SEED1001',
    invoiceNumber: 'INV-SEED1001',
    userId: rider1._id,
    bookingType: 'ride',
    rideBookingId: completedRide._id,
    amount: 151,
    method: 'upi',
    gatewayMode: 'test',
    gatewayOrderId: 'order_seed_1001',
    gatewayPaymentId: 'pay_seed_1001',
    status: 'successful',
  });

  // 5. Bus Operators, Buses, Routes, Schedules
  const [op1, op2] = await BusOperator.insertMany([
    {
      userId: opUser1._id,
      operatorName: 'GreenLine Travels',
      contactPerson: 'Rajesh Kulkarni',
      email: 'operator@ridenow.com',
      phone: '9800000008',
      address: 'Majestic Bus Terminal Hub, Bengaluru',
      businessIdNumber: 'GSTIN29AABCG1234F1Z5',
      approvalStatus: 'approved',
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
    },
    {
      userId: opUser2._id,
      operatorName: 'Skyway Express',
      contactPerson: 'Meera Menon',
      email: 'skyway@ridenow.com',
      phone: '9800000009',
      address: 'Koyambedu Hub, Chennai',
      businessIdNumber: 'GSTIN33AABCS5678H1Z9',
      approvalStatus: 'approved',
      reviewedBy: adminUser._id,
      reviewedAt: new Date(),
    },
    {
      userId: pendingOpUser._id,
      operatorName: 'MetroLink Coaches',
      contactPerson: 'Sanjay Rao',
      email: 'operator.pending@ridenow.com',
      phone: '9800000010',
      address: 'Hitech City, Hyderabad',
      businessIdNumber: 'GSTIN36AABCM9999K1Z2',
      approvalStatus: 'pending',
    },
  ]);

  const [bus1, bus2, bus3] = await Bus.insertMany([
    {
      operatorId: op1._id,
      busName: 'GreenLine Electric Volvo 9600',
      busNumber: 'KA01FA8801',
      busType: 'Volvo Multi-Axle',
      totalSeats: 32,
      seatLayout: { rows: 8, leftCols: 2, rightCols: 2, deckType: 'single' },
      amenities: ['Wi-Fi', 'USB Charging', 'Live GPS', 'AC', 'Water Bottle', 'Reading Light'],
      status: 'active',
    },
    {
      operatorId: op1._id,
      busName: 'GreenLine Night Cruiser',
      busNumber: 'KA01FA8802',
      busType: 'AC Sleeper',
      totalSeats: 24,
      seatLayout: { rows: 8, leftCols: 1, rightCols: 2, deckType: 'sleeper' },
      amenities: ['Blanket', 'Pillow', 'Charging Point', 'AC', 'Emergency Exit'],
      status: 'active',
    },
    {
      operatorId: op2._id,
      busName: 'Skyway Intercity Express',
      busNumber: 'TN09XY4410',
      busType: 'AC Seater',
      totalSeats: 32,
      seatLayout: { rows: 8, leftCols: 2, rightCols: 2, deckType: 'single' },
      amenities: ['AC', 'Wi-Fi', 'Recliner Seats', 'CCTV'],
      status: 'active',
    },
  ]);

  const [routeBlrChn, routeBlrHyd, routeBlrMys] = await Route.insertMany([
    {
      operatorId: op1._id,
      routeName: 'Bengaluru → Chennai Express',
      originCity: 'Bengaluru',
      destinationCity: 'Chennai',
      intermediateStops: [
        { city: 'Hosur', stopName: 'Hosur Bypass', arrivalOffsetMin: 60, kmFromOrigin: 42 },
        { city: 'Vellore', stopName: 'Vellore New Bus Stand', arrivalOffsetMin: 210, kmFromOrigin: 215 },
      ],
      distanceKm: 348,
      estimatedDurationMin: 390,
      isActive: true,
    },
    {
      operatorId: op1._id,
      routeName: 'Bengaluru → Hyderabad Overnight',
      originCity: 'Bengaluru',
      destinationCity: 'Hyderabad',
      intermediateStops: [
        { city: 'Anantapur', stopName: 'Anantapur Bypass', arrivalOffsetMin: 180, kmFromOrigin: 212 },
        { city: 'Kurnool', stopName: 'Kurnool Toll Plaza', arrivalOffsetMin: 300, kmFromOrigin: 360 },
      ],
      distanceKm: 575,
      estimatedDurationMin: 540,
      isActive: true,
    },
    {
      operatorId: op2._id,
      routeName: 'Bengaluru → Mysuru Rapid',
      originCity: 'Bengaluru',
      destinationCity: 'Mysuru',
      intermediateStops: [
        { city: 'Mandya', stopName: 'Mandya Central', arrivalOffsetMin: 105, kmFromOrigin: 98 },
      ],
      distanceKm: 145,
      estimatedDurationMin: 180,
      isActive: true,
    },
  ]);

  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const dayAfter = formatDateOffset(2);

  const [sch1, sch2, sch3, sch4, sch5] = await Schedule.insertMany([
    {
      operatorId: op1._id,
      busId: bus1._id,
      routeId: routeBlrChn._id,
      journeyDate: today,
      departureTime: '08:30',
      arrivalTime: '15:00',
      basePrice: 890,
      totalSeats: 32,
      availableSeatsCount: 28,
      bookedSeats: ['1A', '1B', '2C', '3D'],
      status: 'scheduled',
    },
    {
      operatorId: op1._id,
      busId: bus2._id,
      routeId: routeBlrHyd._id,
      journeyDate: today,
      departureTime: '21:30',
      arrivalTime: '06:30',
      basePrice: 1290,
      totalSeats: 24,
      availableSeatsCount: 22,
      bookedSeats: ['1A', '2B'],
      status: 'scheduled',
    },
    {
      operatorId: op1._id,
      busId: bus1._id,
      routeId: routeBlrChn._id,
      journeyDate: tomorrow,
      departureTime: '09:00',
      arrivalTime: '15:30',
      basePrice: 920,
      totalSeats: 32,
      availableSeatsCount: 30,
      bookedSeats: ['4A', '4B'],
      status: 'scheduled',
    },
    {
      operatorId: op2._id,
      busId: bus3._id,
      routeId: routeBlrMys._id,
      journeyDate: today,
      departureTime: '10:15',
      arrivalTime: '13:15',
      basePrice: 450,
      totalSeats: 32,
      availableSeatsCount: 29,
      bookedSeats: ['2A', '2B', '5C'],
      status: 'scheduled',
    },
    {
      operatorId: op2._id,
      busId: bus3._id,
      routeId: routeBlrChn._id,
      journeyDate: dayAfter,
      departureTime: '14:00',
      arrivalTime: '20:30',
      basePrice: 780,
      totalSeats: 32,
      availableSeatsCount: 32,
      bookedSeats: [],
      status: 'scheduled',
    },
  ]);

  // Sample Bus Booking for rider1
  const sampleBusBooking = await BusBooking.create({
    bookingReference: 'RNB-847291',
    userId: rider1._id,
    scheduleId: sch1._id,
    operatorId: op1._id,
    busId: bus1._id,
    routeId: routeBlrChn._id,
    seats: ['1A', '1B'],
    passengers: [
      { name: 'Ananya Sharma', age: 27, gender: 'Female', seatNumber: '1A' },
      { name: 'Priya Sharma', age: 24, gender: 'Female', seatNumber: '1B' },
    ],
    contactEmail: 'rider@ridenow.com',
    contactPhone: '9800000002',
    pricePerSeat: 890,
    convenienceFee: 40,
    discountAmount: 0,
    totalAmount: 1820,
    paymentStatus: 'successful',
    bookingStatus: 'confirmed',
  });

  await Payment.create({
    transactionId: 'TXN-SEED2001',
    invoiceNumber: 'INV-SEED2001',
    userId: rider1._id,
    bookingType: 'bus',
    busBookingId: sampleBusBooking._id,
    amount: 1820,
    method: 'card',
    gatewayMode: 'test',
    gatewayOrderId: 'order_seed_2001',
    gatewayPaymentId: 'pay_seed_2001',
    status: 'successful',
  });

  // 6. Promotions
  const nextMonth = new Date();
  nextMonth.setDate(nextMonth.getDate() + 45);
  await Promotion.insertMany([
    {
      code: 'RIDENOW20',
      title: '20% Off Local Rides',
      description: 'Save 20% up to ₹100 on bikes, autos, and cabs.',
      applicableTo: 'ride',
      discountType: 'percentage',
      discountValue: 20,
      maxDiscountAmount: 100,
      minBookingValue: 50,
      validUntil: nextMonth,
      isActive: true,
      createdBy: adminUser._id,
    },
    {
      code: 'BUSFIRST150',
      title: 'Flat ₹150 Off Bus Tickets',
      description: 'Flat ₹150 discount on intercity bus bookings above ₹700.',
      applicableTo: 'bus',
      discountType: 'fixed',
      discountValue: 150,
      maxDiscountAmount: 150,
      minBookingValue: 700,
      validUntil: nextMonth,
      isActive: true,
      createdBy: adminUser._id,
    },
  ]);

  // 7. Sample Complaint & Notifications
  await Complaint.create({
    reporterId: rider2._id,
    bookingType: 'general',
    category: 'fare_dispute',
    subject: 'Pickup wait-time clarification',
    description: 'Driver arrived 6 minutes after ETA due to traffic near Silk Board junction.',
    severity: 'low',
    status: 'open',
  });

  await Notification.insertMany([
    {
      userId: rider1._id,
      role: 'rider',
      title: 'Welcome to RideNow',
      message: 'Use promo code RIDENOW20 for 20% off your next local ride or BUSFIRST150 on intercity buses.',
      type: 'system',
    },
    {
      userId: adminUser._id,
      role: 'admin',
      title: 'Pending Approvals',
      message: '1 new driver (Deepak Patel) and 1 bus operator (MetroLink Coaches) await verification.',
      type: 'approval',
    },
  ]);

  console.log('[Seed] Successfully seeded RideNow database with sample users, drivers, buses, schedules, and promos.');
  return { seeded: true };
}

if (require.main === module) {
  connectDB()
    .then(() => seedDatabase({ forceReset: process.argv.includes('--reset') }))
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
