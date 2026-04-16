'use strict';

const nodemailer = require('nodemailer');

exports.handler = async function (event) {
  /* ── Only POST ── */
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Method not allowed' })
    };
  }

  /* ── Parse JSON body ── */
  var name, email, message;
  try {
    var body = JSON.parse(event.body || '{}');
    name    = String(body.name    || '').trim();
    email   = String(body.email   || '').trim();
    message = String(body.message || '').trim();
  } catch (e) {
    console.error('Body parse error:', e.message);
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Invalid request body' })
    };
  }

  /* ── Server-side validation ── */
  if (!name || !email || !message) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Missing required fields' })
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Invalid email address' })
    };
  }
  if (message.length < 10) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Message too short' })
    };
  }

  /* ── SMTP config from environment variables ── */
  var smtpHost = process.env.SMTP_HOST;
  var smtpUser = process.env.SMTP_USER;
  var smtpPass = process.env.SMTP_PASS;
  var smtpPort = parseInt(process.env.SMTP_PORT || '465', 10);
  var toEmail  = process.env.SMTP_TO || smtpUser;  /* recipient — defaults to sender account */

  if (!smtpHost || !smtpUser || !smtpPass) {
    console.error('Missing SMTP environment variables (SMTP_HOST / SMTP_USER / SMTP_PASS)');
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Server configuration error' })
    };
  }

  /* port 465 → secure: true (SSL)  |  port 587 → secure: false (STARTTLS) */
  var secure = (smtpPort === 465);

  var transporter = nodemailer.createTransport({
    host:   smtpHost,
    port:   smtpPort,
    secure: secure,
    auth: {
      user: smtpUser,
      pass: smtpPass
    },
    tls: {
      rejectUnauthorized: true
    }
  });

  /* ── Send ── */
  try {
    await transporter.sendMail({
      from:    '"Al-Hasna Group Website" <' + smtpUser + '>',
      to:      toEmail,
      replyTo: '"' + name + '" <' + email + '>',
      subject: 'New Message \u2014 Al-Hasna Group Website',
      text:    'Name: ' + name + '\nEmail: ' + email + '\n\nMessage:\n' + message,
      html:    '<p><strong>Name:</strong> '    + esc(name)    + '</p>' +
               '<p><strong>Email:</strong> '   + esc(email)   + '</p>' +
               '<p><strong>Message:</strong></p><p>' + esc(message).replace(/\n/g, '<br>') + '</p>'
    });

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: true })
    };

  } catch (err) {
    console.error('Nodemailer send error:', err.message);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: 'Failed to send email. Please try again or contact us directly.' })
    };
  }
};

/* ── HTML escape for email body ── */
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
