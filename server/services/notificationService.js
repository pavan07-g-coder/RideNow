const Notification = require('../models/Notification');
const User = require('../models/User');
const nodemailer = require('nodemailer');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

/**
 * Create a persisted notification and push it in real time via Socket.IO.
 */
async function notifyUser({ userId, role, title, message, type = 'system', relatedId = '' }) {
  if (!userId) return null;
  const doc = await Notification.create({
    userId,
    role,
    title,
    message,
    type,
    relatedId: String(relatedId || ''),
  });

  if (ioInstance) {
    ioInstance.to(`user:${userId.toString()}`).emit('notification:new', doc);
  }
  return doc;
}

/**
 * Notify all active administrators.
 */
async function notifyAdmins({ title, message, type = 'approval', relatedId = '' }) {
  const admins = await User.find({ role: 'admin', status: 'active' }).select('_id');
  return Promise.all(
    admins.map((admin) =>
      notifyUser({
        userId: admin._id,
        role: 'admin',
        title,
        message,
        type,
        relatedId,
      })
    )
  );
}

/**
 * Optional SMTP email dispatcher with safe dev console fallback.
 */
async function sendEmail({ to, subject, html, text }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.log(`[Email Dev Fallback] To: ${to} | Subject: ${subject} | ${text || ''}`);
    return { delivered: false, mode: 'dev-console' };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'noreply@ridenow.local',
    to,
    subject,
    text,
    html,
  });

  return { delivered: true, messageId: info.messageId };
}

module.exports = {
  setSocketIO,
  getSocketIO,
  notifyUser,
  notifyAdmins,
  sendEmail,
};
