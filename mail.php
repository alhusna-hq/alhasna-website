<?php
/**
 * Al-Hasna Group — contact-form mail handler
 *
 * Requires PHPMailer (manual install, no Composer):
 *   PHPMailer/src/Exception.php
 *   PHPMailer/src/PHPMailer.php
 *   PHPMailer/src/SMTP.php
 *
 * PHPMailer download: https://github.com/PHPMailer/PHPMailer/releases
 * Extract the archive and keep only the src/ directory.
 */

// ── Load SMTP credentials via guarded config ────────────────────────────────
define('MAIL_GUARD', true);
require __DIR__ . '/mail.config.php';

// ── Load PHPMailer (manual / Composer-free install) ─────────────────────────
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require __DIR__ . '/PHPMailer/src/Exception.php';
require __DIR__ . '/PHPMailer/src/PHPMailer.php';
require __DIR__ . '/PHPMailer/src/SMTP.php';

// ── Response headers ────────────────────────────────────────────────────────
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: https://alhasani.iq');
header('X-Content-Type-Options: nosniff');

// ── Method guard ────────────────────────────────────────────────────────────
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

// ── Server-side honeypot ─────────────────────────────────────────────────────
// JS sends _honey in every FormData submission.
// Bots that fill all form fields will fill this too; humans leave it empty.
// Silently succeed so bots believe the submission worked.
if (!empty($_POST['_honey'])) {
    echo json_encode(['success' => true]);
    exit;
}

// ── Collect & sanitize inputs ────────────────────────────────────────────────
// strip_tags removes any HTML/script injection; mb_substr enforces length caps.
$name    = mb_substr(trim(strip_tags($_POST['name']    ?? '')), 0, 100,  'UTF-8');
$email   = mb_substr(trim(strip_tags($_POST['email']   ?? '')), 0, 200,  'UTF-8');
$phone   = mb_substr(trim(strip_tags($_POST['phone']   ?? '')), 0, 30,   'UTF-8');
$message = mb_substr(trim(strip_tags($_POST['message'] ?? '')), 0, 2000, 'UTF-8');

// ── Server-side validation ───────────────────────────────────────────────────
if (!$name || !$email || !$message) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'Required fields missing']);
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'Invalid email address']);
    exit;
}

if (mb_strlen($message, 'UTF-8') < 10) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'Message too short']);
    exit;
}

// ── Build plain-text body ────────────────────────────────────────────────────
$phoneRow  = $phone ? "\nPhone:   $phone" : '';
$plainBody =
    "New enquiry — Al-Hasna Group Website\n" .
    "═══════════════════════════════════════════\n" .
    "Name:    $name\n" .
    "Email:   $email" .
    $phoneRow . "\n" .
    "═══════════════════════════════════════════\n" .
    "Message:\n$message\n" .
    "═══════════════════════════════════════════\n" .
    "Sent via the contact form at alhasani.iq";

// ── Build HTML body ──────────────────────────────────────────────────────────
// All user-supplied values are run through htmlspecialchars before insertion.
$esc = function (string $v): string {
    return htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
};

$phoneHtml = $phone
    ? '<tr>
        <td style="padding:6px 0;color:#888;font-size:13px;white-space:nowrap">Phone</td>
        <td style="padding:6px 12px;font-weight:600;color:#1a1a1a">' . $esc($phone) . '</td>
       </tr>'
    : '';

$htmlBody = '<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 16px;background:#f5f3ef;font-family:Georgia,\'Times New Roman\',serif">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e0d8;border-radius:4px;overflow:hidden">

    <!-- Header -->
    <div style="background:#1a1a1a;padding:28px 32px">
      <p style="margin:0 0 6px;color:#c8a96e;font-size:11px;letter-spacing:3px;text-transform:uppercase">Al-Hasna Group</p>
      <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:400;letter-spacing:1px">New Website Enquiry</h1>
    </div>

    <!-- Sender details -->
    <div style="padding:32px 32px 24px">
      <table style="border-collapse:collapse;width:100%">
        <tr>
          <td style="padding:6px 0;color:#888;font-size:13px;white-space:nowrap">Name</td>
          <td style="padding:6px 12px;font-weight:600;color:#1a1a1a">' . $esc($name) . '</td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#888;font-size:13px;white-space:nowrap">Email</td>
          <td style="padding:6px 12px">
            <a href="mailto:' . $esc($email) . '" style="color:#c8a96e;text-decoration:none">' . $esc($email) . '</a>
          </td>
        </tr>
        ' . $phoneHtml . '
      </table>
    </div>

    <!-- Divider -->
    <div style="margin:0 32px;border-top:1px solid #e4e0d8"></div>

    <!-- Message body -->
    <div style="padding:24px 32px 32px">
      <p style="margin:0 0 10px;color:#888;font-size:13px;text-transform:uppercase;letter-spacing:1px">Message</p>
      <p style="margin:0;color:#1a1a1a;font-size:15px;line-height:1.75">' . nl2br($esc($message)) . '</p>
    </div>

    <!-- Footer -->
    <div style="padding:16px 32px;background:#f5f3ef;border-top:1px solid #e4e0d8">
      <p style="margin:0;font-size:11px;color:#aaa">Sent from the contact form at alhasani.iq</p>
    </div>

  </div>
</body>
</html>';

// ── Send via SMTP ────────────────────────────────────────────────────────────
$mail = new PHPMailer(true);
try {
    // Transport
    $mail->isSMTP();
    $mail->Host       = SMTP_HOST;
    $mail->SMTPAuth   = true;
    $mail->Username   = SMTP_USER;
    $mail->Password   = SMTP_PASS;
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;  // SSL on connect — correct for port 465
    $mail->Port       = SMTP_PORT;
    $mail->CharSet    = 'UTF-8';
    $mail->SMTPDebug  = 0;  // Production: 0=off. To debug: set to 2, check error_log.

    // The From address MUST match the authenticated SMTP account.
    // aplus.net rejects mismatched From addresses as spoofing.
    $mail->setFrom(SMTP_USER, 'Al-Hasna Group Website');
    $mail->addAddress(MAIL_TO, MAIL_TO_NAME);

    // Reply-To lets you hit Reply in your email client and reach the sender directly.
    $mail->addReplyTo($email, $name);

    // Email content
    $mail->Subject = 'Website Enquiry — ' . $name;
    $mail->isHTML(true);
    $mail->Body    = $htmlBody;
    $mail->AltBody = $plainBody;   // Plain-text fallback for non-HTML clients

    $mail->send();
    echo json_encode(['success' => true]);

} catch (Exception $e) {
    // Log the real error internally — NEVER expose SMTP internals to the browser.
    error_log('[mail.php] PHPMailer send failure | error: ' . $mail->ErrorInfo . ' | from: ' . $email);
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error'   => 'Message could not be delivered. Please try again or contact us directly at info@alhasani.iq'
    ]);
}
