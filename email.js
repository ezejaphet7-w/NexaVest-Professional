const nodemailer = require('nodemailer');
async function sendWelcomeEmail({ firstName, lastName, email }) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const username = process.env.SMTP_USER;
  const password = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM || username;
  if (!host || !username || !password || !from) {
    console.log('Welcome email skipped: SMTP settings are not configured.');
    return { skipped: true };
  }
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: username,
      pass: password
    }
  });
  return transporter.sendMail({
    from,
    to: email,
    subject: 'Welcome to NexaVest',
    text:
      'Hello ' + firstName + ' ' + lastName +
      ',\n\nWelcome to NexaVest. Your account has been created successfully.\n\nThank you for joining us.\n\nNexaVest Support',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:25px;color:#222">
        <h2 style="color:#1746a2">Welcome to NexaVest</h2>
        <p>Hello ${escapeHtml(firstName)} ${escapeHtml(lastName)},</p>
        <p>Your NexaVest account has been created successfully.</p>
        <p>Thank you for joining us.</p>
        <p>Regards,<br><strong>NexaVest Support</strong></p>
      </div>
    `
  });
}
function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}
module.exports = { sendWelcomeEmail };
