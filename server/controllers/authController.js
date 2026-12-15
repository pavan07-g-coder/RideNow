const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const BusOperator = require('../models/BusOperator');
const { signToken } = require('../middleware/auth');
const { sendEmail } = require('../services/notificationService');

async function attachRoleProfile(user) {
  const safeUser = user.toObject ? user.toObject() : { ...user };
  delete safeUser.passwordHash;
  delete safeUser.resetPasswordToken;
  delete safeUser.resetPasswordExpires;

  if (safeUser.role === 'driver') {
    const driver = await Driver.findOne({ userId: safeUser._id });
    const vehicle = driver ? await Vehicle.findOne({ driverId: driver._id }) : null;
    safeUser.driverProfile = driver;
    safeUser.vehicleProfile = vehicle;
  } else if (safeUser.role === 'operator') {
    const operator = await BusOperator.findOne({ userId: safeUser._id });
    safeUser.operatorProfile = operator;
  }
  return safeUser;
}

function sendAuthResponse(res, statusCode, userPayload, token, message) {
  res.cookie('ridenow_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.status(statusCode).json({
    success: true,
    message,
    token,
    user: userPayload,
  });
}

exports.register = async (req, res, next) => {
  try {
    const { fullName, email, mobile, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedMobile = mobile.trim();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { mobile: normalizedMobile }],
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or mobile number already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Public registration strictly creates a rider account; never allows admin escalation.
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      mobile: normalizedMobile,
      passwordHash,
      role: 'rider',
      status: 'active',
    });

    const token = signToken(user);
    const userPayload = await attachRoleProfile(user);
    return sendAuthResponse(res, 201, userPayload, token, 'Registration successful.');
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { identifier, email, password } = req.body;
    const loginKey = (identifier || email || '').trim();
    if (!loginKey || !password) {
      return res.status(400).json({ success: false, message: 'Email/mobile and password are required.' });
    }

    const query = loginKey.includes('@')
      ? { email: loginKey.toLowerCase() }
      : { mobile: loginKey };

    const user = await User.findOne(query).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account is suspended. Please contact support.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);
    const userPayload = await attachRoleProfile(user);
    return sendAuthResponse(res, 200, userPayload, token, 'Login successful.');
  } catch (err) {
    next(err);
  }
};

exports.logout = async (req, res) => {
  res.clearCookie('ridenow_token');
  return res.json({ success: true, message: 'Logged out successfully.' });
};

exports.getMe = async (req, res, next) => {
  try {
    const userPayload = await attachRoleProfile(req.user);
    return res.json({ success: true, user: userPayload });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: String(email || '').toLowerCase().trim() });
    if (!user) {
      // Do not leak account existence in production message
      return res.json({
        success: true,
        message: 'If an account matches that email, password reset instructions have been issued.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password?token=${rawToken}`;
    const emailRes = await sendEmail({
      to: user.email,
      subject: 'RideNow Password Reset',
      text: `Reset your RideNow password using this link (valid for 30 minutes): ${resetUrl}`,
      html: `<p>Reset your RideNow password using this link (valid for 30 minutes): <a href="${resetUrl}">${resetUrl}</a></p>`,
    });

    return res.json({
      success: true,
      message: 'Password reset instructions have been sent.',
      ...(emailRes.mode === 'dev-console' ? { devResetToken: rawToken } : {}),
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Valid reset token and password (min 6 chars) are required.',
      });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+resetPasswordToken +resetPasswordExpires');

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired password reset token.' });
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.json({ success: true, message: 'Password has been reset successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};
