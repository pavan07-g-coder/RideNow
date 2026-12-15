const express = require('express');
const router = express.Router();
const rideController = require('../controllers/rideController');
const { protect, authorize } = require('../middleware/auth');

router.post('/estimate', rideController.estimateFare);

router.use(protect);
router.post('/book', authorize('rider'), rideController.bookRide);
router.post('/:id/retry-match', authorize('rider'), rideController.retryMatching);
router.get('/:id', rideController.getRide);
router.get('/:id/track', rideController.trackRide);
router.put('/:id/cancel', rideController.cancelRide);
router.post('/:id/messages', authorize('rider', 'driver'), rideController.sendMessage);

module.exports = router;
