const nodemailer = require('nodemailer');

let cachedTransporter = null;

/**
 * Lazily initialize and reuse the Nodemailer SMTP transporter.
 */
function getTransporter() {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error(
      'SMTP configuration is incomplete. Check SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.'
    );
  }

  const port = Number(SMTP_PORT);

  cachedTransporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465, // true for port 465 (SSL), false for STARTTLS (587)
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  return cachedTransporter;
}

/**
 * Send a transactional email via Nodemailer.
 *
 * @param {Object} options
 * @param {string} [options.to] - Recipient email address
 * @param {string} [options.email] - Alias for recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} [options.text] - Plain-text fallback body
 * @param {string} [options.html] - HTML email body
 * @param {string} [options.from] - Optional custom sender string
 */
const sendEmail = async (options = {}) => {
  const recipient = options.to || options.email;

  if (!recipient) {
    throw new Error('Recipient email address is required');
  }
  if (!options.subject) {
    throw new Error('Email subject is required');
  }

  const transporter = getTransporter();

  const mailOptions = {
    from: options.from || `MediQueue Clinic <${process.env.SMTP_USER}>`,
    to: recipient,
    subject: options.subject,
    text: options.text,
    html: options.html,
  };

  const info = await transporter.sendMail(mailOptions);
  return info;
};

module.exports = sendEmail;
