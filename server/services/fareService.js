const PricingRule = require('../models/PricingRule');
const Promotion = require('../models/Promotion');
const { haversineDistanceKm } = require('../utils/helpers');

const DEFAULT_PRICING_RULES = [
  {
    vehicleCategory: 'bike',
    displayName: 'RideNow Moto',
    baseFare: 20,
    perKmRate: 8,
    minimumFare: 25,
    platformFee: 5,
    surgeMultiplier: 1.0,
    nightSurchargePercent: 15,
    driverSharePercent: 85,
    cancellationFee: 15,
  },
  {
    vehicleCategory: 'auto',
    displayName: 'RideNow Auto',
    baseFare: 30,
    perKmRate: 13,
    minimumFare: 40,
    platformFee: 8,
    surgeMultiplier: 1.0,
    nightSurchargePercent: 15,
    driverSharePercent: 82,
    cancellationFee: 20,
  },
  {
    vehicleCategory: 'cab',
    displayName: 'RideNow Cab',
    baseFare: 50,
    perKmRate: 18,
    minimumFare: 70,
    platformFee: 15,
    surgeMultiplier: 1.0,
    nightSurchargePercent: 15,
    driverSharePercent: 80,
    cancellationFee: 35,
  },
];

async function ensurePricingRules() {
  const count = await PricingRule.countDocuments();
  if (count === 0) {
    await PricingRule.insertMany(DEFAULT_PRICING_RULES);
  }
  return PricingRule.find().sort({ baseFare: 1 });
}

async function validatePromoCode({ code, subtotal, scope }) {
  if (!code || !code.trim()) {
    return { valid: false, discountAmount: 0, promo: null, message: '' };
  }
  const normalized = code.trim().toUpperCase();
  const now = new Date();
  const promo = await Promotion.findOne({
    code: normalized,
    isActive: true,
    validFrom: { $lte: now },
    validUntil: { $gte: now },
  });

  if (!promo) {
    return { valid: false, discountAmount: 0, promo: null, message: 'Promo code is invalid or expired.' };
  }
  if (promo.applicableTo !== 'all' && promo.applicableTo !== scope) {
    return { valid: false, discountAmount: 0, promo: null, message: `Promo code applies only to ${promo.applicableTo} bookings.` };
  }
  if (promo.usedCount >= promo.usageLimit) {
    return { valid: false, discountAmount: 0, promo: null, message: 'Promo code usage limit reached.' };
  }
  if (subtotal < promo.minBookingValue) {
    return {
      valid: false,
      discountAmount: 0,
      promo: null,
      message: `Minimum booking value of ₹${promo.minBookingValue} required for ${normalized}.`,
    };
  }

  let discountAmount = 0;
  if (promo.discountType === 'percentage') {
    discountAmount = Math.round((subtotal * promo.discountValue) / 100);
    if (promo.maxDiscountAmount > 0) {
      discountAmount = Math.min(discountAmount, promo.maxDiscountAmount);
    }
  } else {
    discountAmount = Math.min(promo.discountValue, subtotal);
  }

  return {
    valid: true,
    discountAmount,
    promo,
    message: `Applied ${normalized} (-₹${discountAmount})`,
  };
}

function computeCategoryFare(rule, distanceKm, discountAmount = 0) {
  const rawDistanceFare = Math.round(distanceKm * rule.perKmRate);
  const basePlusDistance = Math.max(rule.minimumFare, rule.baseFare + rawDistanceFare);
  const surgeAmount = Math.round(basePlusDistance * Math.max(0, (rule.surgeMultiplier || 1) - 1));

  const hour = new Date().getHours();
  const isNight = hour >= 22 || hour < 5;
  const nightSurcharge = isNight
    ? Math.round((basePlusDistance * (rule.nightSurchargePercent || 0)) / 100)
    : 0;

  const grossFare = basePlusDistance + surgeAmount + nightSurcharge + (rule.platformFee || 0);
  const totalFare = Math.max(rule.minimumFare, grossFare - discountAmount);
  const driverEarnings = Math.round((totalFare * (rule.driverSharePercent || 82)) / 100);

  return {
    baseFare: rule.baseFare,
    distanceFare: rawDistanceFare,
    perKmRate: rule.perKmRate,
    platformFee: rule.platformFee || 0,
    surgeMultiplier: rule.surgeMultiplier || 1,
    surgeAmount,
    nightSurcharge,
    discountAmount,
    totalFare,
    driverEarnings,
    currency: 'INR',
  };
}

async function estimateRideFares({ pickup, destination, promoCode = '' }) {
  const distanceKm = haversineDistanceKm(pickup.lat, pickup.lng, destination.lat, destination.lng);
  const rules = await ensurePricingRules();

  const speedMap = { bike: 32, auto: 25, cab: 28 };
  const estimates = [];

  for (const rule of rules) {
    const preDiscount = computeCategoryFare(rule, distanceKm, 0);
    let promoResult = { valid: false, discountAmount: 0, message: '' };
    if (promoCode) {
      promoResult = await validatePromoCode({
        code: promoCode,
        subtotal: preDiscount.totalFare,
        scope: 'ride',
      });
    }
    const fareBreakdown = computeCategoryFare(rule, distanceKm, promoResult.discountAmount);
    const speedKmh = speedMap[rule.vehicleCategory] || 28;
    const estimatedDurationMin = Math.max(4, Math.round((distanceKm / speedKmh) * 60));

    estimates.push({
      vehicleCategory: rule.vehicleCategory,
      displayName: rule.displayName,
      distanceKm,
      estimatedDurationMin,
      etaMinutes: rule.vehicleCategory === 'bike' ? 3 : rule.vehicleCategory === 'auto' ? 4 : 6,
      fareBreakdown,
      promoApplied: promoResult.valid ? promoCode.trim().toUpperCase() : '',
      promoMessage: promoResult.message,
    });
  }

  return { distanceKm, estimates };
}

module.exports = {
  DEFAULT_PRICING_RULES,
  ensurePricingRules,
  validatePromoCode,
  computeCategoryFare,
  estimateRideFares,
};
