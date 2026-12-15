const { body } = require('express-validator');

exports.registerValidator = [
  body('fullName').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2-100 characters.'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required.'),
  body('mobile').trim().isLength({ min: 8, max: 16 }).withMessage('Valid mobile number is required.'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
];

exports.loginValidator = [
  body('password').notEmpty().withMessage('Password is required.'),
];

exports.driverRegisterValidator = [
  body('fullName').trim().isLength({ min: 2 }).withMessage('Full name is required.'),
  body('email').isEmail().withMessage('Valid email is required.'),
  body('mobile').trim().isLength({ min: 8, max: 16 }).withMessage('Valid mobile number is required.'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
  body('address').trim().isLength({ min: 4 }).withMessage('Address is required.'),
  body('licenceNumber').trim().isLength({ min: 5 }).withMessage('Driving licence number is required.'),
  body('licenceExpiryDate').isISO8601().withMessage('Valid licence expiry date is required.'),
  body('vehicleType').isIn(['bike', 'auto', 'cab']).withMessage('Vehicle type must be bike, auto, or cab.'),
  body('registrationNumber').trim().isLength({ min: 4 }).withMessage('Vehicle registration number is required.'),
  body('vehicleModel').trim().isLength({ min: 2 }).withMessage('Vehicle model is required.'),
];

exports.operatorRegisterValidator = [
  body('operatorName').trim().isLength({ min: 2 }).withMessage('Operator name is required.'),
  body('contactPerson').trim().isLength({ min: 2 }).withMessage('Contact person is required.'),
  body('email').isEmail().withMessage('Valid email is required.'),
  body('phone').trim().isLength({ min: 8, max: 16 }).withMessage('Valid phone number is required.'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
  body('address').trim().isLength({ min: 4 }).withMessage('Business address is required.'),
  body('businessIdNumber').trim().isLength({ min: 5 }).withMessage('Business ID number is required.'),
];
