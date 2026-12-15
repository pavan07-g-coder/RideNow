const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const RideBooking = require('../models/RideBooking');
const { haversineDistanceKm } = require('../utils/helpers');
const { notifyUser, getSocketIO } = require('./notificationService');

const offerTimers = new Map();

function clearOfferTimer(rideId) {
  const key = String(rideId);
  if (offerTimers.has(key)) {
    clearTimeout(offerTimers.get(key));
    offerTimers.delete(key);
  }
}

/**
 * Find the nearest approved, online, available driver with an active vehicle of the requested category.
 */
async function findAndAssignBestDriver(rideId) {
  clearOfferTimer(rideId);
  const ride = await RideBooking.findById(rideId);
  if (!ride || ['ride_completed', 'cancelled', 'driver_accepted', 'driver_arriving', 'ride_started'].includes(ride.status)) {
    return null;
  }

  const candidateVehicles = await Vehicle.find({
    category: ride.vehicleCategory,
    status: 'active',
  }).select('driverId registrationNumber model photoUrl capacity color category');

  const vehicleByDriver = new Map();
  const candidateDriverIds = [];
  for (const v of candidateVehicles) {
    const dKey = v.driverId.toString();
    if (!ride.rejectedDriverIds.some((id) => id.toString() === dKey)) {
      vehicleByDriver.set(dKey, v);
      candidateDriverIds.push(v.driverId);
    }
  }

  if (candidateDriverIds.length === 0) {
    ride.status = 'searching';
    ride.driverId = null;
    ride.vehicleId = null;
    ride.currentOfferDriverId = null;
    ride.offerExpiresAt = null;
    await ride.save();

    const io = getSocketIO();
    if (io) {
      io.to(`ride:${ride._id}`).emit('ride:no_drivers', {
        rideId: ride._id,
        status: 'searching',
        message: 'No drivers available right now. Keep searching or cancel anytime.',
      });
    }
    return null;
  }

  const eligibleDrivers = await Driver.find({
    _id: { $in: candidateDriverIds },
    approvalStatus: 'approved',
    isOnline: true,
    isAvailable: true,
    activeRideId: null,
  }).populate('userId', 'fullName mobile profilePhoto status');

  const activeEligible = eligibleDrivers.filter((d) => d.userId && d.userId.status === 'active');

  if (activeEligible.length === 0) {
    ride.status = 'searching';
    ride.driverId = null;
    ride.vehicleId = null;
    ride.currentOfferDriverId = null;
    ride.offerExpiresAt = null;
    await ride.save();

    const io = getSocketIO();
    if (io) {
      io.to(`ride:${ride._id}`).emit('ride:no_drivers', {
        rideId: ride._id,
        status: 'searching',
        message: 'All nearby drivers are currently busy. You can retry matching or try another category.',
      });
    }
    return null;
  }

  // Sort by distance from pickup point, breaking ties with higher rating
  activeEligible.sort((a, b) => {
    const [aLng, aLat] = a.currentLocation?.coordinates || [77.5946, 12.9716];
    const [bLng, bLat] = b.currentLocation?.coordinates || [77.5946, 12.9716];
    const distA = haversineDistanceKm(ride.pickup.lat, ride.pickup.lng, aLat, aLng);
    const distB = haversineDistanceKm(ride.pickup.lat, ride.pickup.lng, bLat, bLng);
    if (Math.abs(distA - distB) > 0.3) return distA - distB;
    return (b.ratingAverage || 4.5) - (a.ratingAverage || 4.5);
  });

  const bestDriver = activeEligible[0];
  const bestVehicle = vehicleByDriver.get(bestDriver._id.toString());
  const [dLng, dLat] = bestDriver.currentLocation?.coordinates || [ride.pickup.lng, ride.pickup.lat];
  const distToPickup = haversineDistanceKm(ride.pickup.lat, ride.pickup.lng, dLat, dLng);
  const etaMinutes = Math.max(2, Math.min(25, Math.round(distToPickup * 2.5)));
  const timeoutSec = Number(process.env.DRIVER_OFFER_TIMEOUT_SEC || 25);

  ride.status = 'driver_assigned';
  ride.driverId = bestDriver._id;
  ride.vehicleId = bestVehicle._id;
  ride.currentOfferDriverId = bestDriver._id;
  ride.offerExpiresAt = new Date(Date.now() + timeoutSec * 1000);
  ride.etaMinutes = etaMinutes;
  await ride.save();

  const populatedRide = await RideBooking.findById(ride._id)
    .populate('riderId', 'fullName mobile profilePhoto')
    .populate({ path: 'driverId', populate: { path: 'userId', select: 'fullName mobile profilePhoto' } })
    .populate('vehicleId');

  const io = getSocketIO();
  if (io) {
    io.to(`user:${bestDriver.userId._id}`).emit('driver:ride_request', populatedRide);
    io.to(`ride:${ride._id}`).emit('ride:updated', populatedRide);
    io.to(`user:${ride.riderId}`).emit('ride:updated', populatedRide);
  }

  await notifyUser({
    userId: bestDriver.userId._id,
    role: 'driver',
    title: 'New Ride Request',
    message: `Pickup: ${ride.pickup.address} (${ride.distanceKm} km · ₹${ride.fareBreakdown.totalFare})`,
    type: 'ride',
    relatedId: ride._id,
  });

  await notifyUser({
    userId: ride.riderId,
    role: 'rider',
    title: 'Driver Assigned',
    message: `${bestDriver.userId.fullName} has been matched to your ${ride.vehicleCategory} ride. Waiting for confirmation.`,
    type: 'ride',
    relatedId: ride._id,
  });

  // Schedule auto-reassignment if driver does not respond in time
  const timer = setTimeout(async () => {
    try {
      const latest = await RideBooking.findById(rideId);
      if (
        latest &&
        latest.status === 'driver_assigned' &&
        latest.currentOfferDriverId &&
        latest.currentOfferDriverId.toString() === bestDriver._id.toString()
      ) {
        latest.rejectedDriverIds.push(bestDriver._id);
        await latest.save();
        await findAndAssignBestDriver(rideId);
      }
    } catch (e) {
      console.error('[DriverMatching] Timeout reassignment error:', e.message);
    }
  }, timeoutSec * 1000);

  if (timer.unref) timer.unref();
  offerTimers.set(String(rideId), timer);

  return populatedRide;
}

module.exports = {
  findAndAssignBestDriver,
  clearOfferTimer,
};
