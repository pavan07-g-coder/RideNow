const express = require('express');
const router = express.Router();
const riderController = require('../controllers/riderController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

router.use(protect);

router.get('/profile', riderController.getProfile);
router.put('/profile', upload.single('profilePhoto'), riderController.updateProfile);
router.get('/bookings', authorize('rider', 'admin'), riderController.getBookings);
router.get('/notifications', riderController.getNotifications);
router.put('/notifications/read', riderController.markNotificationsRead);
router.post('/complaints', riderController.createComplaint);
router.get('/complaints', riderController.getMyComplaints);
router.post('/reviews', authorize('rider'), riderController.submitReview);

module.exports = router;
