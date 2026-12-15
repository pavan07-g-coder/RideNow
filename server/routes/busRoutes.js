const express = require('express');
const router = express.Router();
const busController = require('../controllers/busController');

router.get('/cities', busController.getMetaCities);
router.get('/search', busController.searchBuses);
router.get('/:id', busController.getScheduleDetails);
router.get('/:id/seats', busController.getSeatMap);

module.exports = router;
