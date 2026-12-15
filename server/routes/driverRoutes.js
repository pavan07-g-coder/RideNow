const express = require('express');
const router = express.Router();
const driverController = require('../controllers/driverController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { validateRequest } = require('../middleware/errorHandler');
const { driverRegisterValidator } = require('../validators/authValidators');

router.post(
  '/register',
  upload.fields([
    { name: 'profilePhoto', maxCount: 1 },
    { name: 'licenceDocument', maxCount: 1 },
    { name: 'vehiclePhoto', maxCount: 1 },
  ]),
  driverRegisterValidator,
  validateRequest,
  driverController.registerDriver
);

router.use(protect, authorize('driver'));

router.get('/profile', driverController.getProfile);
router.put('/profile', driverController.updateProfile);
router.put('/availability', driverController.updateAvailability);
router.put('/location', driverController.updateLiveLocation);
router.get('/requests', driverController.getRequests);
router.put('/requests/:id/accept', driverController.acceptRequest);
router.put('/requests/:id/reject', driverController.rejectRequest);
router.put('/rides/:id/status', driverController.updateRideStatus);
router.get('/history', driverController.getHistoryAndEarnings);

module.exports = router;
