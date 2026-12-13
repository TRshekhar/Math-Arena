const nodemailer = require('nodemailer');
const { env } = require('../config/env');

let transporter = null;

function getTransport() {
  if (!env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  const transport = getTransport();
  if (!transport) {
    // Development fallback: no SMTP configured, print the mail instead.
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n${text}\n`);
    return;
  }
  await transport.sendMail({ from: env.MAIL_FROM, to, subject, text, html });
}

function sendPasswordResetEmail(to, link) {
  const minutes = env.PASSWORD_RESET_EXPIRES_MIN;
  return sendMail({
    to,
    subject: 'Reset your BrainBlitz password',
    text: `Use this link to choose a new password (valid for ${minutes} minutes):\n\n${link}\n\nIf you did not ask for this, ignore this email.`,
    html: `<p>Use this link to choose a new password (valid for ${minutes} minutes):</p><p><a href="${link}">${link}</a></p><p>If you did not ask for this, ignore this email.</p>`,
  });
}

module.exports = { sendMail, sendPasswordResetEmail };
