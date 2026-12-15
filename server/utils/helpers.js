const crypto = require('crypto');

/**
 * Haversine distance in kilometres between two { lat, lng } coordinates.
 */
function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadFactor = 1.25; // approximate urban road distance factor
  return Math.max(0.5, Number((R * c * roadFactor).toFixed(2)));
}

function generateCode(prefix, length = 6) {
  const rand = crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length).toUpperCase();
  return `${prefix}-${rand}`;
}

function generateOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getPagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

module.exports = {
  haversineDistanceKm,
  generateCode,
  generateOtp,
  getPagination,
};
