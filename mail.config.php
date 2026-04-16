<?php
/**
 * Al-Hasna Group — SMTP configuration
 *
 * This file may only be loaded from mail.php (or another trusted PHP file
 * that defines MAIL_GUARD before requiring this file).  Accessing it directly
 * via HTTP returns 403 because it produces no output and exits immediately.
 *
 * Ideal placement: one directory ABOVE public_html so it is never web-accessible.
 * If your host does not allow files outside public_html, this guard is the
 * next-best protection.
 */
if (!defined('MAIL_GUARD')) {
    http_response_code(403);
    exit;
}

// ── SMTP credentials ────────────────────────────────────────────────────────
define('SMTP_HOST', 'securemail.aplus.net');
define('SMTP_USER', 'info@alhasani.iq');
define('SMTP_PASS', 'inf@cisco@123');
define('SMTP_PORT', 465);          // SSL on connect (SMTPS)

// ── Delivery target ─────────────────────────────────────────────────────────
// The mailbox where every contact-form submission should land.
define('MAIL_TO',      'info@alhasani.iq');
define('MAIL_TO_NAME', 'Al-Hasna Group');
