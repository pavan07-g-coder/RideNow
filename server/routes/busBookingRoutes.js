const express = require('express');
const router = express.Router();
const busController = require('../controllers/busController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.post('/lock-seats', authorize('rider'), busController.lockSeats);
router.post('/confirm', authorize('rider'), busController.confirmBooking);
router.get('/:id', busController.getBooking);
router.put('/:id/cancel', busController.cancelBooking);

module.exports = router;
