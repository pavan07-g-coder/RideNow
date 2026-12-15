const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/users', adminController.getUsers);
router.put('/users/:id/status', adminController.updateUserStatus);
router.get('/drivers', adminController.getDrivers);
router.put('/drivers/:id/approve', adminController.approveDriver);
router.put('/drivers/:id/reject', adminController.rejectDriver);
router.put('/drivers/:id/suspend', adminController.suspendDriver);
router.get('/operators', adminController.getOperators);
router.put('/operators/:id/status', adminController.updateOperatorStatus);
router.get('/vehicles', adminController.getVehiclesAndPricing);
router.put('/pricing/:category', adminController.updatePricingRule);
router.get('/rides', adminController.getRides);
router.get('/buses', adminController.getBusOverview);
router.get('/payments', adminController.getPayments);
router.post('/payments/:id/refund', adminController.refundPayment);
router.get('/promotions', adminController.getPromotions);
router.post('/promotions', adminController.createPromotion);
router.put('/promotions/:id/toggle', adminController.togglePromotion);
router.get('/safety', adminController.getSafetyAndAudit);
router.put('/complaints/:id', adminController.updateComplaint);
router.get('/reports', adminController.getReports);

module.exports = router;
