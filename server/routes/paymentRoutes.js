const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

router.post('/webhook', paymentController.handleWebhook);

router.use(protect);
router.post('/create', paymentController.createOrder);
router.post('/verify', paymentController.verifyPayment);
router.get('/invoice/:bookingType/:bookingId', paymentController.getInvoice);

module.exports = router;
