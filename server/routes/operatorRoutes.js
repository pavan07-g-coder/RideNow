const express = require('express');
const router = express.Router();
const operatorController = require('../controllers/operatorController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { validateRequest } = require('../middleware/errorHandler');
const { operatorRegisterValidator } = require('../validators/authValidators');

router.post(
  '/register',
  upload.single('registrationDoc'),
  operatorRegisterValidator,
  validateRequest,
  operatorController.registerOperator
);

router.use(protect, authorize('operator'));

router.get('/dashboard', operatorController.getDashboard);
router.post('/buses', upload.array('photos', 4), operatorController.createBus);
router.put('/buses/:id', operatorController.updateBus);
router.delete('/buses/:id', operatorController.deleteBus);
router.post('/routes', operatorController.createRoute);
router.post('/schedules', operatorController.createSchedule);
router.put('/schedules/:id', operatorController.updateSchedule);

module.exports = router;
