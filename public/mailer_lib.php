<?php
declare(strict_types=1);

if (!defined('WEMANTCHE_MAILER_LIB_LOADED')) {
    define('WEMANTCHE_MAILER_LIB_LOADED', true);
}

if (!function_exists('loadEnvFiles')) {
    function loadEnvFiles(): void {
        $candidates = [
            __DIR__ . '/.env',
            dirname(__DIR__) . '/.env',
            dirname(dirname(__DIR__)) . '/.env',
        ];
        if (!empty($_SERVER['DOCUMENT_ROOT'])) {
            $docRoot = rtrim((string)$_SERVER['DOCUMENT_ROOT'], "/\\");
            if ($docRoot !== '') {
                $candidates[] = $docRoot . '/.env';
                $candidates[] = dirname($docRoot) . '/.env';
            }
        }
        $candidates = array_values(array_unique($candidates));
        foreach ($candidates as $file) {
            if (!@is_file($file) || !@is_readable($file)) {
                continue;
            }
            $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if ($lines === false) {
                continue;
            }
            foreach ($lines as $line) {
                $trimmed = ltrim(trim($line), "\xEF\xBB\xBF");
                if ($trimmed === '' || strpos($trimmed, '#') === 0) {
                    continue;
                }
                if (stripos($trimmed, 'export ') === 0) {
                    $trimmed = trim(substr($trimmed, 7));
                }
                $eqPos = strpos($trimmed, '=');
                if ($eqPos === false) {
                    continue;
                }
                $key = trim(substr($trimmed, 0, $eqPos));
                $val = trim(substr($trimmed, $eqPos + 1));
                $len = strlen($val);
                if ($len >= 2 && ($val[0] === '"' || $val[0] === "'")) {
                    $quote = $val[0];
                    $endPos = strrpos($val, $quote, 1);
                    if ($endPos !== false) {
                        $after = trim(substr($val, $endPos + 1));
                        if ($after === '' || strpos($after, '#') === 0) {
                            $val = substr($val, 1, $endPos - 1);
                        }
                    }
                }
                if ($key === '') {
                    continue;
                }
                $currentEnv = getenv($key);
                $currentArr = $_ENV[$key] ?? ($_SERVER[$key] ?? false);
                $existingVal = $currentEnv !== false ? (string)$currentEnv : ($currentArr !== false ? (string)$currentArr : false);
                if ($existingVal === false || ($existingVal === '' && $val !== '')) {
                    @putenv($key . '=' . $val);
                    $_ENV[$key] = $val;
                    $_SERVER[$key] = $val;
                }
            }
        }
    }
}

loadEnvFiles();

if (!function_exists('getEnvStr')) {
    function getEnvStr(string $key, string $default = ''): string {
        $v = getenv($key);
        if ($v === false || trim((string)$v) === '') {
            if (isset($_ENV[$key]) && trim((string)$_ENV[$key]) !== '') {
                $v = $_ENV[$key];
            } elseif (isset($_SERVER[$key]) && trim((string)$_SERVER[$key]) !== '') {
                $v = $_SERVER[$key];
            }
        }
        if ($v === false || $v === null) {
            return $default;
        }
        $trimmed = trim((string)$v);
        return $trimmed === '' ? $default : $trimmed;
    }
}

if (!function_exists('sendJson')) {
    function sendJson(int $status, array $payload): void {
        http_response_code($status);
        $flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
        if (defined('JSON_INVALID_UTF8_SUBSTITUTE')) {
            $flags |= JSON_INVALID_UTF8_SUBSTITUTE;
        }
        $encoded = json_encode($payload, $flags);
        if ($encoded === false) {
            http_response_code(500);
            echo '{"error":"Erreur encodage JSON."}';
        } else {
            echo $encoded;
        }
        exit;
    }
}

if (!function_exists('getPdo')) {
    function getPdo(): PDO {
        if (!extension_loaded('pdo_pgsql')) {
            throw new RuntimeException('Extension PHP pdo_pgsql non activée.');
        }
        $host = getEnvStr('PGHOST', '127.0.0.1');
        $port = getEnvStr('PGPORT', '5432');
        $dbname = getEnvStr('PGDATABASE');
        $user = getEnvStr('PGUSER');
        $password = getenv('PGPASSWORD');
        if ($password === false || $password === '') {
            $password = $_ENV['PGPASSWORD'] ?? ($_SERVER['PGPASSWORD'] ?? '');
        }
        $password = (string)$password;
        $sslRaw = strtolower(getEnvStr('PGSSL', 'false'));

        if ($dbname === '' || $user === '') {
            throw new RuntimeException('Configuration .env PostgreSQL manquante.');
        }

        $dsn = sprintf('pgsql:host=%s;port=%s;dbname=%s', $host, $port, $dbname);
        if ($sslRaw === 'true' || $sslRaw === 'require' || $sslRaw === '1') {
            $dsn .= ';sslmode=require';
        }

        return new PDO($dsn, $user, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
}

if (!function_exists('makeId')) {
    function makeId(string $table): string {
        $prefix = preg_replace('/[^a-z]/', '', substr($table, 0, 4)) ?: 'rec';
        $ts = base_convert((string)(int)round(microtime(true) * 1000), 10, 36);
        $rand = substr(bin2hex(random_bytes(4)), 0, 5);
        return $prefix . '-' . $ts . '-' . $rand;
    }
}

if (!function_exists('resolveSafeOrigin')) {
    function resolveSafeOrigin(): string {
        $configured = getEnvStr('APP_URL');
        if ($configured !== '') {
            $parts = parse_url($configured);
            if (is_array($parts) && !empty($parts['scheme']) && !empty($parts['host'])) {
                $scheme = strtolower($parts['scheme']);
                if ($scheme === 'http' || $scheme === 'https') {
                    $port = isset($parts['port']) ? ':' . $parts['port'] : '';
                    return $scheme . '://' . $parts['host'] . $port;
                }
            }
        }
        $proto = wmIsHttpsRequest() ? 'https' : 'http';
        $host = '';
        if (!empty($_SERVER['HTTP_X_FORWARDED_HOST'])) {
            $host = trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_HOST'])[0]);
        } elseif (!empty($_SERVER['HTTP_HOST'])) {
            $host = trim((string)$_SERVER['HTTP_HOST']);
        }
        if ($host === '' || !preg_match('/^[a-z0-9.-]+(?::\d+)?$/i', $host)) {
            return 'https://wemantche.com';
        }
        return $proto . '://' . $host;
    }
}

function wmIsHttpsRequest(): bool {
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $rawProto = strtolower(trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_PROTO'])[0]));
        if ($rawProto === 'https') {
            return true;
        }
    }
    return !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
}

function wmEnsureAuthAndMailTables(PDO $pdo): void {
    static $ready = false;
    if ($ready) {
        return;
    }
    $ready = true;
    $statements = [
        'ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "must_reset" boolean DEFAULT false',
        'CREATE TABLE IF NOT EXISTS "auth_otps" (
            "id" text PRIMARY KEY NOT NULL,
            "user_id" text NOT NULL,
            "email" text NOT NULL,
            "purpose" text NOT NULL,
            "code_hash" text NOT NULL,
            "attempts" integer DEFAULT 0,
            "consumed" boolean DEFAULT false,
            "expires_at" bigint NOT NULL,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE INDEX IF NOT EXISTS "idx_auth_otps_lookup" ON "auth_otps" USING btree ("email", "purpose", "consumed", "expires_at")',
        'CREATE TABLE IF NOT EXISTS "email_campaigns" (
            "id" text PRIMARY KEY NOT NULL,
            "subject" text NOT NULL,
            "preheader" text DEFAULT \'\',
            "heading" text DEFAULT \'\',
            "banner_url" text DEFAULT \'\',
            "campaign_type" text DEFAULT \'marketing\',
            "audience" text NOT NULL,
            "recipient_emails" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "body_html" text DEFAULT \'\',
            "body_text" text DEFAULT \'\',
            "cta_label" text DEFAULT \'\',
            "cta_url" text DEFAULT \'\',
            "recipients_count" integer DEFAULT 0,
            "sent_count" integer DEFAULT 0,
            "failed_count" integer DEFAULT 0,
            "status" text DEFAULT \'envoyée\',
            "sent_by" text DEFAULT \'\',
            "sent_at" bigint,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE INDEX IF NOT EXISTS "idx_email_campaigns_sent_at" ON "email_campaigns" USING btree ("sent_at" DESC)',
        'CREATE TABLE IF NOT EXISTS "email_logs" (
            "id" text PRIMARY KEY NOT NULL,
            "campaign_id" text DEFAULT \'\',
            "recipient_email" text NOT NULL,
            "recipient_name" text DEFAULT \'\',
            "template" text NOT NULL,
            "subject" text NOT NULL,
            "status" text NOT NULL,
            "error_message" text DEFAULT \'\',
            "sent_at" bigint,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE INDEX IF NOT EXISTS "idx_email_logs_sent_at" ON "email_logs" USING btree ("sent_at" DESC)',
        'CREATE INDEX IF NOT EXISTS "idx_email_logs_campaign" ON "email_logs" USING btree ("campaign_id")',
        'CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
            "id" text PRIMARY KEY NOT NULL,
            "email" text NOT NULL,
            "name" text DEFAULT \'\',
            "source" text DEFAULT \'footer\' NOT NULL,
            "status" text DEFAULT \'actif\' NOT NULL,
            "subscribed_at" bigint NOT NULL,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE UNIQUE INDEX IF NOT EXISTS "idx_newsletter_subscribers_email" ON "newsletter_subscribers" USING btree (LOWER("email"))',
        'CREATE INDEX IF NOT EXISTS "idx_newsletter_subscribers_status" ON "newsletter_subscribers" USING btree ("status", "deleted")',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "preheader" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "heading" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "banner_url" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "campaign_type" text DEFAULT \'marketing\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "recipient_emails" jsonb DEFAULT \'[]\'::jsonb',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "cta_label" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "cta_url" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "recipients_count" integer DEFAULT 0',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "sent_count" integer DEFAULT 0',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "failed_count" integer DEFAULT 0',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "sent_by" text DEFAULT \'\'',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "sent_at" bigint',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "created_at" bigint',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "updated_at" bigint',
        'ALTER TABLE "email_campaigns" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "campaign_id" text DEFAULT \'\'',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "recipient_name" text DEFAULT \'\'',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "error_message" text DEFAULT \'\'',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "sent_at" bigint',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "created_at" bigint',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "updated_at" bigint',
        'ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "name" text DEFAULT \'\'',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "source" text DEFAULT \'footer\'',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "status" text DEFAULT \'actif\'',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "subscribed_at" bigint',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "created_at" bigint',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "updated_at" bigint',
        'ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "deleted" boolean DEFAULT false',
    ];
    foreach ($statements as $sql) {
        try {
            $pdo->exec($sql);
        } catch (Throwable $ignored) {
        }
    }
}

function wmGetExistingColumns(PDO $pdo, string $table, bool $refresh = false): array {
    static $cache = [];
    if (!$refresh && isset($cache[$table])) {
        return $cache[$table];
    }
    $cols = [];
    try {
        $stmt = $pdo->prepare(
            'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = :t'
        );
        $stmt->execute([':t' => $table]);
        foreach ($stmt->fetchAll() as $row) {
            if (!empty($row['column_name'])) {
                $cols[(string)$row['column_name']] = true;
            }
        }
    } catch (Throwable $ignored) {
    }
    $cache[$table] = $cols;
    return $cols;
}

function wmAdminRoles(): array {
    return ['admin', 'super_admin', 'moderateur', 'support'];
}

function wmWriterRoles(): array {
    return ['redacteur'];
}

function wmStaffRoles(): array {
    return ['admin', 'super_admin', 'moderateur', 'support', 'redacteur'];
}

function wmIsValidEmail(string $email): bool {
    $clean = trim($email);
    return $clean !== '' && strlen($clean) <= 180 && filter_var($clean, FILTER_VALIDATE_EMAIL) !== false;
}

function wmMaskEmail(string $email): string {
    $clean = trim($email);
    $at = strpos($clean, '@');
    if ($at === false || $at <= 1) {
        return $clean;
    }
    $local = substr($clean, 0, $at);
    $domain = substr($clean, $at + 1);
    $visibleLen = min(2, strlen($local));
    $visible = substr($local, 0, $visibleLen);
    $dots = str_repeat('•', max(2, strlen($local) - $visibleLen));
    return $visible . $dots . '@' . $domain;
}

function wmEscapeHtml(string $str): string {
    return htmlspecialchars($str, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function wmSanitizeCtaUrl(string $rawUrl, string $appUrl = ''): string {
    $val = trim($rawUrl);
    if ($val === '') {
        return '';
    }
    if (strpos($val, '/') === 0 && strpos($val, '//') !== 0) {
        $base = rtrim($appUrl, '/');
        return $base !== '' ? ($base . $val) : $val;
    }
    $parts = parse_url($val);
    if (is_array($parts) && !empty($parts['scheme']) && !empty($parts['host'])) {
        $scheme = strtolower($parts['scheme']);
        if ($scheme === 'https' || $scheme === 'http') {
            return $val;
        }
    }
    return '';
}

function wmGetSmtpConfig(): array {
    $host = getEnvStr('SMTP_HOST', 'mail.wemantche.com');
    $port = (int)(getEnvStr('SMTP_PORT', '465') ?: '465');
    if ($port <= 0) {
        $port = 465;
    }
    $secureEnv = strtolower(getEnvStr('SMTP_SECURE', ''));
    $secure = $secureEnv !== '' ? ($secureEnv === 'true') : ($port === 465);
    $user = getEnvStr('SMTP_USER', 'contact@wemantche.com');
    $pass = getEnvStr('SMTP_PASSWORD') ?: (getEnvStr('SMTP_PASS') ?: getEnvStr('MAIL_PASSWORD'));
    $fromEmail = getEnvStr('SMTP_FROM_EMAIL', $user !== '' ? $user : 'contact@wemantche.com');
    $fromName = getEnvStr('SMTP_FROM_NAME', 'WEMANTCHE REDACTION');
    return [
        'host' => $host,
        'port' => $port,
        'secure' => $secure,
        'user' => $user,
        'pass' => $pass,
        'fromEmail' => $fromEmail,
        'fromName' => $fromName,
        'imapHost' => getEnvStr('IMAP_HOST', $host ?: 'mail.wemantche.com'),
        'imapPort' => (int)(getEnvStr('IMAP_PORT', '993') ?: '993'),
        'pop3Port' => (int)(getEnvStr('POP3_PORT', '995') ?: '995'),
    ];
}

function wmIsSmtpConfigured(): bool {
    $cfg = wmGetSmtpConfig();
    return $cfg['host'] !== '' && $cfg['user'] !== '' && $cfg['pass'] !== '';
}

function wmGetSmtpPublicInfo(): array {
    $cfg = wmGetSmtpConfig();
    return [
        'configured' => wmIsSmtpConfigured(),
        'host' => $cfg['host'],
        'port' => $cfg['port'],
        'secure' => $cfg['secure'],
        'user' => $cfg['user'],
        'fromEmail' => $cfg['fromEmail'],
        'fromName' => $cfg['fromName'],
        'imapHost' => $cfg['imapHost'],
        'imapPort' => $cfg['imapPort'],
        'pop3Port' => $cfg['pop3Port'],
    ];
}

function wmInterpolateCampaignTokens(string $text, string $name, string $email): string {
    $safeName = trim($name) !== '' ? trim($name) : 'Client';
    $safeEmail = trim($email);
    $out = preg_replace('/\{\{\s*nom\s*\}\}/iu', $safeName, $text) ?? $text;
    $out = preg_replace('/\{\{\s*email\s*\}\}/iu', $safeEmail, $out) ?? $out;
    return $out;
}

function wmRenderBrandedEmail(array $opts): array {
    $appUrl = resolveSafeOrigin();
    $heading = (string)($opts['heading'] ?? '');
    $bannerUrl = wmSanitizeCtaUrl((string)($opts['bannerUrl'] ?? ''), $appUrl);
    $greeting = (string)($opts['greeting'] ?? '');
    $preheader = (string)($opts['preheader'] ?? $heading);
    $paragraphs = is_array($opts['paragraphs'] ?? null) ? $opts['paragraphs'] : [];
    $codeBox = is_array($opts['codeBox'] ?? null) ? $opts['codeBox'] : null;
    $infoRows = is_array($opts['infoRows'] ?? null) ? $opts['infoRows'] : [];
    $ctaLabel = (string)($opts['ctaLabel'] ?? '');
    $ctaUrl = wmSanitizeCtaUrl((string)($opts['ctaUrl'] ?? ''), $appUrl);
    $footerNote = (string)($opts['footerNote'] ?? 'Cet email vous a été envoyé par WEMANTCHE REDACTION. Pour toute question, répondez directement à contact@wemantche.com.');

    $paragraphsHtml = '';
    foreach ($paragraphs as $p) {
        $trimmed = trim((string)$p);
        if ($trimmed === '') {
            continue;
        }
        $paragraphsHtml .= '<p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.65;">'
            . nl2br(wmEscapeHtml($trimmed), false) . '</p>' . "\n";
    }

    $codeHtml = '';
    if ($codeBox !== null) {
        $captionHtml = !empty($codeBox['caption'])
            ? '<div style="margin-top:8px;font-size:13px;color:#475569;">' . wmEscapeHtml((string)$codeBox['caption']) . '</div>'
            : '';
        $codeHtml = '<div style="margin:22px 0;padding:20px;background:#eff6ff;border:1px dashed #2563eb;border-radius:12px;text-align:center;">'
            . '<div style="font-family:\'Courier New\',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;">'
            . wmEscapeHtml((string)($codeBox['code'] ?? '')) . '</div>' . $captionHtml . '</div>';
    }

    $infoHtml = '';
    if (!empty($infoRows)) {
        $rowsStr = '';
        foreach ($infoRows as $row) {
            $rowsStr .= '<tr>'
                . '<td style="padding:10px 14px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;width:38%;">' . wmEscapeHtml((string)($row['label'] ?? '')) . '</td>'
                . '<td style="padding:10px 14px;font-size:14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">' . wmEscapeHtml((string)($row['value'] ?? '')) . '</td>'
                . '</tr>';
        }
        $infoHtml = '<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">'
            . $rowsStr . '</table>';
    }

    $ctaHtml = '';
    if ($ctaUrl !== '' && $ctaLabel !== '') {
        $ctaHtml = '<div style="margin:24px 0 10px;text-align:center;">'
            . '<a href="' . wmEscapeHtml($ctaUrl) . '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">'
            . wmEscapeHtml($ctaLabel) . '</a></div>';
    }

    $year = date('Y');
    $greetingHtml = $greeting !== ''
        ? '<p style="margin:0 0 14px;font-size:15px;font-weight:600;color:#0f172a;">' . wmEscapeHtml($greeting) . '</p>'
        : '';

    $html = '<!doctype html><html lang="fr"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>'
        . wmEscapeHtml($heading) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">'
        . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' . wmEscapeHtml($preheader) . '</div>'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">'
        . '<tr><td align="center">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">'
        . '<tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:24px 28px;color:#ffffff;">'
        . '<div style="font-size:18px;font-weight:800;letter-spacing:0.3px;">WEMANTCHE <span style="color:#93c5fd;">REDACTION</span></div>'
        . '<div style="margin-top:4px;font-size:12px;color:#cbd5e1;">Documents académiques &amp; professionnels sur mesure</div>'
        . '</td></tr>'
        . ($bannerUrl !== '' ? '<tr><td style="padding:0;line-height:0;background:#0f172a;"><img src="' . wmEscapeHtml($bannerUrl) . '" alt="' . wmEscapeHtml($heading) . '" style="display:block;width:100%;max-height:240px;object-fit:cover;border:0;" /></td></tr>' : '')
        . '<tr><td style="padding:28px;">'
        . '<h1 style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#0f172a;">' . wmEscapeHtml($heading) . '</h1>'
        . $greetingHtml . $paragraphsHtml . $codeHtml . $infoHtml . $ctaHtml
        . '</td></tr>'
        . '<tr><td style="padding:18px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">'
        . wmEscapeHtml($footerNote) . '<br/><span style="color:#94a3b8;">© ' . $year . ' WEMANTCHE REDACTION · contact@wemantche.com</span>'
        . '</td></tr></table></td></tr></table></body></html>';

    $textLines = ['WEMANTCHE REDACTION', $heading, ''];
    if ($greeting !== '') {
        $textLines[] = $greeting;
        $textLines[] = '';
    }
    foreach ($paragraphs as $p) {
        $trimmed = trim((string)$p);
        if ($trimmed !== '') {
            $textLines[] = $trimmed;
        }
    }
    if ($codeBox !== null) {
        $textLines[] = '';
        $textLines[] = 'CODE : ' . (string)($codeBox['code'] ?? '');
        if (!empty($codeBox['caption'])) {
            $textLines[] = (string)$codeBox['caption'];
        }
    }
    if (!empty($infoRows)) {
        $textLines[] = '';
        foreach ($infoRows as $row) {
            $textLines[] = '- ' . (string)($row['label'] ?? '') . ' : ' . (string)($row['value'] ?? '');
        }
    }
    if ($ctaUrl !== '' && $ctaLabel !== '') {
        $textLines[] = '';
        $textLines[] = $ctaLabel . ' : ' . $ctaUrl;
    }
    $textLines[] = '';
    $textLines[] = $footerNote;

    return ['html' => $html, 'text' => implode("\n", $textLines)];
}

function wmWriteEmailLog(PDO $pdo, array $entry): void {
    try {
        wmEnsureAuthAndMailTables($pdo);
        $nowMs = (int)round(microtime(true) * 1000);
        $stmt = $pdo->prepare('
            INSERT INTO "email_logs" (
                "id", "campaign_id", "recipient_email", "recipient_name", "template",
                "subject", "status", "error_message", "sent_at", "created_at", "updated_at", "deleted"
            ) VALUES (
                :id, :campaign_id, :recipient_email, :recipient_name, :template,
                :subject, :status, :error_message, :sent_at, :created_at, :updated_at, false
            )
        ');
        $stmt->execute([
            ':id' => makeId('email_logs'),
            ':campaign_id' => (string)($entry['campaign_id'] ?? ''),
            ':recipient_email' => strtolower((string)($entry['to'] ?? '')),
            ':recipient_name' => (string)($entry['to_name'] ?? ''),
            ':template' => (string)($entry['template'] ?? 'custom'),
            ':subject' => mb_substr((string)($entry['subject'] ?? ''), 0, 220, 'UTF-8'),
            ':status' => (string)($entry['status'] ?? 'envoyé'),
            ':error_message' => mb_substr((string)($entry['error_message'] ?? ''), 0, 320, 'UTF-8'),
            ':sent_at' => $nowMs,
            ':created_at' => $nowMs,
            ':updated_at' => $nowMs,
        ]);
    } catch (Throwable $ignored) {
    }
}

function wmSmtpReadResponse($socket): array {
    $lines = [];
    $code = 0;
    while (!feof($socket)) {
        $line = fgets($socket, 2048);
        if ($line === false) {
            break;
        }
        $lines[] = rtrim($line, "\r\n");
        if (preg_match('/^(\d{3})([ -])/', $line, $m)) {
            $code = (int)$m[1];
            if ($m[2] === ' ') {
                break;
            }
        } else {
            break;
        }
    }
    return ['code' => $code, 'message' => implode(' | ', $lines)];
}

function wmSmtpCommand($socket, string $cmd, array $expectedCodes): void {
    if (@fwrite($socket, $cmd . "\r\n") === false) {
        throw new RuntimeException('Erreur d’écriture sur la connexion SMTP.');
    }
    $resp = wmSmtpReadResponse($socket);
    if (!in_array($resp['code'], $expectedCodes, true)) {
        throw new RuntimeException('Erreur SMTP (' . $resp['code'] . ') : ' . $resp['message']);
    }
}

function wmEncodeHeaderUtf8(string $val): string {
    $clean = str_replace(["\r", "\n"], ' ', trim($val));
    if (preg_match('/^[\x20-\x7E]*$/', $clean)) {
        return $clean;
    }
    return '=?UTF-8?B?' . base64_encode($clean) . '?=';
}

function wmExtractDomainFromEmail(string $email, string $fallback = 'wemantche.com'): string {
    $at = strrpos($email, '@');
    if ($at !== false) {
        $dom = preg_replace('/[^a-zA-Z0-9.-]/', '', substr($email, $at + 1));
        if ($dom !== '') {
            return strtolower($dom);
        }
    }
    return $fallback;
}

function wmOpenSmtpSession(?array $cfg = null): array {
    $cfg = $cfg ?? wmGetSmtpConfig();
    if ($cfg['pass'] === '') {
        throw new RuntimeException('Mot de passe SMTP (SMTP_PASSWORD) non configuré sur le serveur.');
    }

    $scheme = $cfg['secure'] ? 'ssl://' : 'tcp://';
    $remote = $scheme . $cfg['host'] . ':' . $cfg['port'];
    $ctx = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'peer_name' => $cfg['host'],
        ],
    ]);

    $errno = 0;
    $errstr = '';
    $socket = @stream_socket_client($remote, $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $ctx);
    if (!$socket) {
        throw new RuntimeException('Connexion SMTP impossible : ' . ($errstr ?: 'erreur ' . $errno));
    }

    stream_set_timeout($socket, 15);
    try {
        $greet = wmSmtpReadResponse($socket);
        if ($greet['code'] !== 220) {
            throw new RuntimeException('Bannière SMTP invalide : ' . $greet['message']);
        }
        $fromDomain = wmExtractDomainFromEmail($cfg['fromEmail'], 'wemantche.com');
        $ehloHost = preg_replace('/[^a-zA-Z0-9.-]/', '', (string)($_SERVER['HTTP_HOST'] ?? $fromDomain)) ?: $fromDomain;
        wmSmtpCommand($socket, 'EHLO ' . $ehloHost, [250]);

        if (!$cfg['secure'] && ($cfg['port'] === 587 || $cfg['port'] === 2525)) {
            wmSmtpCommand($socket, 'STARTTLS', [220]);
            if (!stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('Négociation STARTTLS échouée.');
            }
            wmSmtpCommand($socket, 'EHLO ' . $ehloHost, [250]);
        }

        wmSmtpCommand($socket, 'AUTH LOGIN', [334]);
        wmSmtpCommand($socket, base64_encode($cfg['user']), [334]);
        wmSmtpCommand($socket, base64_encode($cfg['pass']), [235]);

        return [
            'socket' => $socket,
            'cfg' => $cfg,
            'ehloHost' => $ehloHost,
            'fromDomain' => $fromDomain,
            'messagesSent' => 0,
        ];
    } catch (Throwable $e) {
        @fclose($socket);
        throw $e;
    }
}

function wmCloseSmtpSession(?array &$session): void {
    if (!is_array($session) || empty($session['socket'])) {
        $session = null;
        return;
    }
    $socket = $session['socket'];
    if (is_resource($socket)) {
        @fwrite($socket, "QUIT\r\n");
        @fclose($socket);
    }
    $session = null;
}

function wmWriteRawMessageOnSocket($socket, array $cfg, string $fromDomain, array $input): string {
    $to = trim((string)($input['to'] ?? ''));
    $toName = trim((string)($input['toName'] ?? ''));
    $subject = trim((string)($input['subject'] ?? ''));
    $template = trim((string)($input['template'] ?? 'custom'));
    $html = (string)($input['html'] ?? '');
    $text = (string)($input['text'] ?? '');

    wmSmtpCommand($socket, 'MAIL FROM:<' . $cfg['fromEmail'] . '>', [250]);
    wmSmtpCommand($socket, 'RCPT TO:<' . $to . '>', [250, 251]);
    wmSmtpCommand($socket, 'DATA', [354]);

    $boundary = '=_wm_' . bin2hex(random_bytes(12));
    $messageId = '<' . bin2hex(random_bytes(10)) . '@' . $fromDomain . '>';
    $safeFromName = str_replace(['"', "\r", "\n"], '', $cfg['fromName']);
    $safeToName = str_replace(['"', "\r", "\n"], '', $toName);

    $headers = [
        'Date: ' . date('r'),
        'From: ' . wmEncodeHeaderUtf8($safeFromName) . ' <' . $cfg['fromEmail'] . '>',
        'Reply-To: ' . $cfg['fromEmail'],
        'To: ' . ($safeToName !== '' ? (wmEncodeHeaderUtf8($safeToName) . ' <' . $to . '>') : $to),
        'Subject: ' . wmEncodeHeaderUtf8($subject),
        'Message-ID: ' . $messageId,
        'X-Auto-Response-Suppress: OOF, AutoReply',
    ];
    if ($template === 'campaign') {
        $headers[] = 'Precedence: bulk';
    }
    $headers[] = 'MIME-Version: 1.0';
    $headers[] = 'Content-Type: multipart/alternative; boundary="' . $boundary . '"';

    $body = "--{$boundary}\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($text)) . "\r\n"
        . "--{$boundary}\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($html)) . "\r\n"
        . "--{$boundary}--\r\n";

    $rawMessage = implode("\r\n", $headers) . "\r\n\r\n" . $body;
    $rawMessage = str_replace(["\r\n.", "\n."], ["\r\n..", "\n.."], $rawMessage);

    if (@fwrite($socket, $rawMessage . "\r\n.\r\n") === false) {
        throw new RuntimeException('Erreur d’écriture du message SMTP.');
    }
    $dataResp = wmSmtpReadResponse($socket);
    if ($dataResp['code'] !== 250) {
        throw new RuntimeException('Rejet DATA SMTP (' . $dataResp['code'] . ') : ' . $dataResp['message']);
    }
    return $messageId;
}

function wmSendEmailOnSession(PDO $pdo, ?array &$session, array $input): array {
    $to = trim((string)($input['to'] ?? ''));
    $toName = trim((string)($input['toName'] ?? ''));
    $subject = trim((string)($input['subject'] ?? ''));
    $template = trim((string)($input['template'] ?? 'custom'));
    $campaignId = trim((string)($input['campaignId'] ?? ''));

    if (!wmIsValidEmail($to)) {
        $err = 'Adresse email destinataire invalide.';
        wmWriteEmailLog($pdo, [
            'campaign_id' => $campaignId,
            'to' => $to ?: 'invalide',
            'to_name' => $toName,
            'template' => $template,
            'subject' => $subject,
            'status' => 'échec',
            'error_message' => $err,
        ]);
        return ['sent' => false, 'error' => $err];
    }

    $cfg = wmGetSmtpConfig();
    if ($cfg['pass'] === '') {
        $err = 'Mot de passe SMTP (SMTP_PASSWORD) non configuré sur le serveur.';
        wmWriteEmailLog($pdo, [
            'campaign_id' => $campaignId,
            'to' => $to,
            'to_name' => $toName,
            'template' => $template,
            'subject' => $subject,
            'status' => 'ignoré',
            'error_message' => $err,
        ]);
        return ['sent' => false, 'skipped' => true, 'error' => $err];
    }

    $lastException = null;
    for ($attempt = 0; $attempt < 2; $attempt++) {
        try {
            if (!is_array($session) || empty($session['socket']) || !is_resource($session['socket']) || feof($session['socket'])) {
                $session = wmOpenSmtpSession($cfg);
            } elseif (($session['messagesSent'] ?? 0) > 0) {
                wmSmtpCommand($session['socket'], 'RSET', [250]);
            }

            $messageId = wmWriteRawMessageOnSocket($session['socket'], $session['cfg'], $session['fromDomain'], $input);
            $session['messagesSent'] = (int)($session['messagesSent'] ?? 0) + 1;

            wmWriteEmailLog($pdo, [
                'campaign_id' => $campaignId,
                'to' => $to,
                'to_name' => $toName,
                'template' => $template,
                'subject' => $subject,
                'status' => 'envoyé',
            ]);
            return ['sent' => true, 'messageId' => $messageId];
        } catch (Throwable $e) {
            $lastException = $e;
            if (is_array($session) && !empty($session['socket']) && is_resource($session['socket'])) {
                @fclose($session['socket']);
            }
            $session = null;
            // Reconnect once if a reused keep-alive connection dropped mid-session
            if ($attempt === 0 && ($e->getMessage() === '' || stripos($e->getMessage(), 'AUTH') === false)) {
                continue;
            }
            break;
        }
    }

    $safeMsg = mb_substr(($lastException ? $lastException->getMessage() : '') ?: 'Erreur SMTP lors de l’envoi.', 0, 280, 'UTF-8');
    wmWriteEmailLog($pdo, [
        'campaign_id' => $campaignId,
        'to' => $to,
        'to_name' => $toName,
        'template' => $template,
        'subject' => $subject,
        'status' => 'échec',
        'error_message' => $safeMsg,
    ]);
    return ['sent' => false, 'error' => $safeMsg];
}

function wmSendEmail(PDO $pdo, array $input): array {
    $session = null;
    try {
        return wmSendEmailOnSession($pdo, $session, $input);
    } finally {
        wmCloseSmtpSession($session);
    }
}

function wmSendCatalogOrderConfirmationEmail(PDO $pdo, array $order, bool $isFree = false): array {
    $email = trim((string)($order['customer_email'] ?? ''));
    if (!wmIsValidEmail($email)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $rawItems = $order['items'] ?? [];
    if (is_string($rawItems)) {
        $rawItems = json_decode($rawItems, true) ?: [];
    }
    $itemLabels = [];
    if (is_array($rawItems)) {
        foreach ($rawItems as $entry) {
            $obj = is_string($entry) ? (json_decode($entry, true) ?: $entry) : $entry;
            if (is_array($obj)) {
                $title = trim((string)($obj['title'] ?? $obj['name'] ?? 'Document'));
                $qty = (int)($obj['qty'] ?? 1);
                if ($title !== '') {
                    $itemLabels[] = $qty > 1 ? ($title . ' (×' . $qty . ')') : $title;
                }
            } elseif (is_string($obj) && trim($obj) !== '') {
                $itemLabels[] = trim($obj);
            }
        }
    }
    $totalTxt = number_format((float)($order['total'] ?? 0), 0, ',', ' ') . ' FCFA';
    $orderNum = (string)($order['order_number'] ?? $order['id'] ?? '');
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Commande ' . $orderNum . ' confirmée',
        'heading' => 'Commande ' . $orderNum . ' confirmée',
        'greeting' => 'Bonjour ' . (string)($order['customer_name'] ?? 'Client') . ',',
        'paragraphs' => [
            $isFree
                ? 'Votre commande gratuite a bien été validée. Vos documents sont disponibles immédiatement dans votre espace client.'
                : 'Nous avons bien reçu votre paiement. Vos documents sont prêts au téléchargement dans votre espace client.',
        ],
        'infoRows' => [
            ['label' => 'Numéro de commande', 'value' => $orderNum],
            ['label' => 'Documents', 'value' => !empty($itemLabels) ? implode(', ', $itemLabels) : 'Documents du catalogue'],
            ['label' => 'Montant total', 'value' => $isFree ? 'Gratuit' : $totalTxt],
            ['label' => 'Statut', 'value' => (string)($order['status'] ?? 'payée')],
        ],
        'ctaLabel' => 'Télécharger mes documents',
        'ctaUrl' => $appUrl . '/espace-client',
    ]);
    return wmSendEmail($pdo, [
        'to' => $email,
        'toName' => (string)($order['customer_name'] ?? ''),
        'subject' => 'Commande confirmée — ' . ($orderNum ?: 'WEMANTCHE'),
        'template' => 'order_confirmed',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function wmSendCustomOrderConfirmationEmail(PDO $pdo, array $order): array {
    $email = trim((string)($order['customer_email'] ?? ''));
    if (!wmIsValidEmail($email)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $orderNum = (string)($order['order_number'] ?? $order['id'] ?? '');
    $totalTxt = number_format((float)($order['estimated_price'] ?? 0), 0, ',', ' ') . ' FCFA';
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Commande sur mesure ' . $orderNum . ' enregistrée',
        'heading' => 'Commande sur mesure ' . $orderNum . ' confirmée',
        'greeting' => 'Bonjour ' . (string)($order['customer_name'] ?? 'Client') . ',',
        'paragraphs' => [
            'Votre paiement a été confirmé et votre dossier sur mesure a été transmis à notre équipe rédactionnelle.',
            'Vous pouvez suivre chaque étape d’avancement et récupérer votre document final depuis votre espace client.',
        ],
        'infoRows' => [
            ['label' => 'Référence', 'value' => $orderNum],
            ['label' => 'Prestation', 'value' => (string)($order['doc_type'] ?? 'Document sur mesure')],
            ['label' => 'Délai demandé', 'value' => (string)($order['deadline'] ?? 'Standard')],
            ['label' => 'Montant payé', 'value' => $totalTxt],
        ],
        'ctaLabel' => 'Suivre ma commande',
        'ctaUrl' => $appUrl . '/espace-client',
    ]);
    return wmSendEmail($pdo, [
        'to' => $email,
        'toName' => (string)($order['customer_name'] ?? ''),
        'subject' => 'Commande sur mesure payée — ' . ($orderNum ?: 'WEMANTCHE'),
        'template' => 'custom_order_confirmed',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function wmSendNewsletterSubscribedEmail(PDO $pdo, string $email, string $name = ''): array {
    if (!wmIsSmtpConfigured() || !wmIsValidEmail($email)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Votre inscription à la newsletter WEMANTCHE REDACTION est confirmée',
        'heading' => 'Bienvenue dans notre newsletter !',
        'greeting' => 'Bonjour ' . ($name !== '' ? $name : 'cher lecteur') . ',',
        'paragraphs' => [
            'Votre inscription à la newsletter WEMANTCHE REDACTION est bien enregistrée.',
            'Vous recevrez nos nouveaux modèles académiques et professionnels, nos conseils de rédaction et nos offres privilèges.',
        ],
        'ctaLabel' => 'Découvrir le catalogue',
        'ctaUrl' => $appUrl . '/catalogue',
    ]);
    return wmSendEmail($pdo, [
        'to' => $email,
        'toName' => $name,
        'subject' => 'Inscription confirmée — Newsletter WEMANTCHE REDACTION',
        'template' => 'newsletter_welcome',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function wmSendContactNotificationEmails(PDO $pdo, string $name, string $email, string $subject, string $message, string $source = 'contact'): array {
    if (!wmIsSmtpConfigured()) {
        return ['clientSent' => false, 'adminSent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $cfg = wmGetSmtpConfig();
    $adminEmail = getEnvStr('ADMIN_ALERT_EMAIL', $cfg['user'] ?: 'contact@wemantche.com');
    $sourceLabel = $source === 'espace_client' ? 'Espace Client' : 'Page Contact';

    $session = null;
    $clientSent = false;
    $adminSent = false;
    try {
        if (wmIsValidEmail($email)) {
            $clientRendered = wmRenderBrandedEmail([
                'preheader' => 'Nous avons bien reçu votre message : ' . $subject,
                'heading' => 'Votre message a bien été transmis à notre équipe',
                'greeting' => 'Bonjour ' . ($name !== '' ? $name : 'cher utilisateur') . ',',
                'paragraphs' => [
                    'Nous avons bien reçu votre demande et notre équipe éditoriale vous répondra sous 24 heures ouvrées.',
                    'Objet : ' . $subject,
                ],
                'ctaLabel' => 'Visiter mon espace client',
                'ctaUrl' => $appUrl . '/espace-client',
            ]);
            $cRes = wmSendEmailOnSession($pdo, $session, [
                'to' => $email,
                'toName' => $name,
                'subject' => 'Accusé de réception : ' . $subject . ' — WEMANTCHE REDACTION',
                'template' => 'contact_confirmation',
                'html' => $clientRendered['html'],
                'text' => $clientRendered['text'],
            ]);
            $clientSent = !empty($cRes['sent']);
        }

        if (wmIsValidEmail($adminEmail)) {
            $adminRendered = wmRenderBrandedEmail([
                'preheader' => 'Nouveau message (' . $sourceLabel . ') : ' . $subject,
                'heading' => 'Nouveau message support (' . $sourceLabel . ')',
                'paragraphs' => [$message],
                'infoRows' => [
                    ['label' => 'Expéditeur', 'value' => $name !== '' ? $name : 'Visiteur'],
                    ['label' => 'Email', 'value' => $email],
                    ['label' => 'Objet', 'value' => $subject],
                    ['label' => 'Source', 'value' => $sourceLabel],
                ],
                'ctaLabel' => 'Répondre dans l’admin',
                'ctaUrl' => $appUrl . '/admin',
            ]);
            $aRes = wmSendEmailOnSession($pdo, $session, [
                'to' => $adminEmail,
                'toName' => 'Support WEMANTCHE',
                'subject' => '[Contact] ' . $subject . ' — ' . ($name !== '' ? $name : $email),
                'template' => 'contact_admin',
                'html' => $adminRendered['html'],
                'text' => $adminRendered['text'],
            ]);
            $adminSent = !empty($aRes['sent']);
        }
    } finally {
        wmCloseSmtpSession($session);
    }

    return ['clientSent' => $clientSent, 'adminSent' => $adminSent];
}

function wmSendNewOrderAdminEmail(PDO $pdo, string $orderNumber, string $customerName, string $customerEmail, string $kind, string $amountLabel, string $summary): array {
    if (!wmIsSmtpConfigured()) {
        return ['sent' => false, 'skipped' => true];
    }
    $cfg = wmGetSmtpConfig();
    $adminEmail = getEnvStr('ADMIN_ALERT_EMAIL', $cfg['user'] ?: 'contact@wemantche.com');
    if (!wmIsValidEmail($adminEmail)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $title = $kind === 'custom'
        ? ('Nouvelle commande sur mesure payée — ' . $orderNumber)
        : ('Nouvelle commande catalogue — ' . $orderNumber);
    $rendered = wmRenderBrandedEmail([
        'preheader' => $title . ' (' . $amountLabel . ')',
        'heading' => $title,
        'paragraphs' => [$summary],
        'infoRows' => [
            ['label' => 'Référence', 'value' => $orderNumber],
            ['label' => 'Client', 'value' => $customerName . ' (' . $customerEmail . ')'],
            ['label' => 'Montant', 'value' => $amountLabel],
        ],
        'ctaLabel' => 'Gérer dans l’administration',
        'ctaUrl' => $appUrl . '/admin',
    ]);
    return wmSendEmail($pdo, [
        'to' => $adminEmail,
        'toName' => 'Administration WEMANTCHE',
        'subject' => $title,
        'template' => 'admin_order_notice',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function wmSendWriterAccountCreatedEmail(PDO $pdo, string $to, string $name = ''): array {
    if (!wmIsSmtpConfigured() || !wmIsValidEmail($to)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Votre espace rédacteur WEMANTCHE REDACTION est activé',
        'heading' => 'Bienvenue dans l’équipe rédactionnelle !',
        'greeting' => 'Bonjour ' . ($name !== '' ? $name : 'Rédacteur') . ',',
        'paragraphs' => [
            'Un compte rédacteur vient de vous être attribué par l’administration WEMANTCHE REDACTION.',
            'Connectez-vous avec votre adresse email et le mot de passe transmis par l’administrateur pour consulter les commandes qui vous sont confiées et déposer vos livrables.',
        ],
        'infoRows' => [
            ['label' => 'Identifiant', 'value' => $to],
            ['label' => 'Espace dédié', 'value' => $appUrl . '/espace-redacteur'],
        ],
        'ctaLabel' => 'Accéder à mon espace rédaction',
        'ctaUrl' => $appUrl . '/espace-redacteur',
    ]);
    return wmSendEmail($pdo, [
        'to' => $to,
        'toName' => $name,
        'subject' => 'Activation de votre espace rédacteur — WEMANTCHE REDACTION',
        'template' => 'writer_welcome',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function wmSendWriterAssignmentEmail(PDO $pdo, array $opts): array {
    $to = trim((string)($opts['to'] ?? ''));
    if (!wmIsSmtpConfigured() || !wmIsValidEmail($to)) {
        return ['sent' => false, 'skipped' => true];
    }
    $appUrl = resolveSafeOrigin();
    $name = trim((string)($opts['name'] ?? ''));
    $orderNum = trim((string)($opts['orderNumber'] ?? 'Commande')) ?: 'Commande';
    $docType = trim((string)($opts['docType'] ?? 'Commande')) ?: 'Commande';
    $subjectTitle = trim((string)($opts['subjectTitle'] ?? ''));
    $deadline = trim((string)($opts['deadline'] ?? ''));
    $rows = [
        ['label' => 'Référence', 'value' => $orderNum],
        ['label' => 'Prestation', 'value' => $docType],
    ];
    if ($subjectTitle !== '') {
        $rows[] = ['label' => 'Sujet / Détail', 'value' => $subjectTitle];
    }
    if ($deadline !== '') {
        $rows[] = ['label' => 'Délai', 'value' => $deadline];
    }
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Nouvelle commande attribuée : ' . $orderNum,
        'heading' => 'Nouvelle commande attribuée — ' . $orderNum,
        'greeting' => 'Bonjour ' . ($name !== '' ? $name : 'Rédacteur') . ',',
        'paragraphs' => [
            'L’administration vient de vous attribuer la commande ' . $orderNum . '.',
            'Consultez le cahier des charges complet, ajoutez vos notes internes et déposez le livrable final depuis votre espace rédaction.',
        ],
        'infoRows' => $rows,
        'ctaLabel' => 'Ouvrir mon espace rédaction',
        'ctaUrl' => $appUrl . '/espace-redacteur',
    ]);
    return wmSendEmail($pdo, [
        'to' => $to,
        'toName' => $name,
        'subject' => 'Commande attribuée (' . $orderNum . ') — WEMANTCHE REDACTION',
        'template' => 'writer_assigned',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

// ============================================================================
// AUTH, PASSWORD HASHING & SIGNED SESSION TOKENS
// ============================================================================

function wmGetSessionSecret(): string {
    $configured = getEnvStr('SESSION_SECRET');
    if (strlen($configured) >= 16) {
        return hash('sha256', $configured, true);
    }
    $smtpSecret = getEnvStr('SMTP_PASSWORD') ?: getEnvStr('SMTP_PASS');
    $pgPass = getenv('PGPASSWORD');
    if ($pgPass === false || $pgPass === '') {
        $pgPass = $_ENV['PGPASSWORD'] ?? ($_SERVER['PGPASSWORD'] ?? '');
    }
    $material = (string)$pgPass . '|' . $smtpSecret . '|' . getEnvStr('PGDATABASE') . '|' . __DIR__;
    return hash('sha256', $material, true);
}

function wmHashPassword(string $password): string {
    $salt = bin2hex(random_bytes(16));
    $derived = bin2hex(hash_pbkdf2('sha256', $password, $salt, 120000, 32, true));
    return 'pbkdf2_sha256$120000$' . $salt . '$' . $derived;
}

function wmVerifyPassword(string $password, string $storedHash): array {
    $clean = trim($storedHash);
    if ($clean === '' || $password === '') {
        return ['ok' => false, 'needsUpgrade' => false];
    }
    if (strpos($clean, 'pbkdf2_sha256$') === 0) {
        $parts = explode('$', $clean);
        if (count($parts) !== 4) {
            return ['ok' => false, 'needsUpgrade' => false];
        }
        $iter = (int)$parts[1];
        $salt = $parts[2];
        $expectedHex = strtolower($parts[3]);
        if ($iter < 1000 || $salt === '' || !preg_match('/^[a-f0-9]+$/', $expectedHex)) {
            return ['ok' => false, 'needsUpgrade' => false];
        }
        $keyBytes = (int)(strlen($expectedHex) / 2);
        $derived = bin2hex(hash_pbkdf2('sha256', $password, $salt, $iter, $keyBytes, true));
        return [
            'ok' => hash_equals($expectedHex, $derived),
            'needsUpgrade' => $iter < 120000,
        ];
    }
    if (preg_match('/^[a-f0-9]{64}$/i', $clean)) {
        $legacy = hash('sha256', 'wemantche::' . $password);
        return [
            'ok' => hash_equals(strtolower($clean), $legacy),
            'needsUpgrade' => true,
        ];
    }
    return ['ok' => false, 'needsUpgrade' => false];
}

function wmBase64UrlEncode(string $raw): string {
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function wmBase64UrlDecode(string $b64): ?string {
    $pad = strlen($b64) % 4;
    if ($pad > 0) {
        $b64 .= str_repeat('=', 4 - $pad);
    }
    $decoded = base64_decode(strtr($b64, '-_', '+/'), true);
    return $decoded === false ? null : $decoded;
}

function wmSignAuthToken(array $user): string {
    $claims = [
        'sub' => (string)$user['id'],
        'email' => (string)($user['email'] ?? ''),
        'role' => (string)($user['role'] ?? 'client'),
        'name' => (string)($user['name'] ?? ''),
        'exp' => (int)round(microtime(true) * 1000) + (8 * 3600 * 1000),
    ];
    $payloadB64 = wmBase64UrlEncode((string)json_encode($claims, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $sig = wmBase64UrlEncode(hash_hmac('sha256', $payloadB64, wmGetSessionSecret(), true));
    return $payloadB64 . '.' . $sig;
}

function wmVerifyAuthToken(string $token): ?array {
    $parts = explode('.', trim($token));
    if (count($parts) !== 2) {
        return null;
    }
    [$payloadB64, $sigB64] = $parts;
    if ($payloadB64 === '' || $sigB64 === '') {
        return null;
    }
    $expectedSig = wmBase64UrlEncode(hash_hmac('sha256', $payloadB64, wmGetSessionSecret(), true));
    if (!hash_equals($expectedSig, $sigB64)) {
        return null;
    }
    $rawJson = wmBase64UrlDecode($payloadB64);
    if ($rawJson === null) {
        return null;
    }
    $claims = json_decode($rawJson, true);
    if (!is_array($claims) || empty($claims['sub']) || empty($claims['exp'])) {
        return null;
    }
    if ((int)round(microtime(true) * 1000) > (int)$claims['exp']) {
        return null;
    }
    return $claims;
}

function wmSetAuthCookie(string $token): void {
    $https = wmIsHttpsRequest();
    $cookie = 'wm_auth_token=' . rawurlencode($token)
        . '; Path=/; Max-Age=' . (8 * 3600)
        . '; HttpOnly; ' . ($https ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax');
    header('Set-Cookie: ' . $cookie, false);
}

function wmClearAuthCookie(): void {
    $https = wmIsHttpsRequest();
    $cookie = 'wm_auth_token=; Path=/; Max-Age=0; HttpOnly; '
        . ($https ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax');
    header('Set-Cookie: ' . $cookie, false);
}

function wmIsSameOriginMutation(): bool {
    if (!empty($_SERVER['HTTP_X_REQUESTED_WITH'])) {
        return true;
    }
    $host = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? ''))[0]));
    if ($host === '') {
        return false;
    }
    $originHeader = trim((string)($_SERVER['HTTP_ORIGIN'] ?? $_SERVER['HTTP_REFERER'] ?? ''));
    if ($originHeader === '') {
        return false;
    }
    $parts = parse_url($originHeader);
    if (!is_array($parts) || empty($parts['host'])) {
        return false;
    }
    $originHost = strtolower($parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : ''));
    return $originHost === $host;
}

function wmSanitizeUser(array $user): array {
    $hasPassword = !empty($user['password_hash']);
    unset($user['password_hash'], $user['reset_code'], $user['deleted']);
    $user['has_password'] = $hasPassword;
    return $user;
}

function wmResolveAuthenticatedUser(PDO $pdo): ?array {
    $authHeader = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    $customTokenHeader = trim((string)($_SERVER['HTTP_X_AUTH_TOKEN'] ?? $_SERVER['REDIRECT_HTTP_X_AUTH_TOKEN'] ?? ''));
    if (($authHeader === '' || $customTokenHeader === '') && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                $lk = strtolower((string)$k);
                if ($authHeader === '' && $lk === 'authorization') {
                    $authHeader = trim((string)$v);
                } elseif ($customTokenHeader === '' && $lk === 'x-auth-token') {
                    $customTokenHeader = trim((string)$v);
                }
            }
        }
    }

    $token = '';
    $fromCookie = false;
    if (stripos($authHeader, 'Bearer ') === 0) {
        $token = trim(substr($authHeader, 7));
    } elseif ($customTokenHeader !== '') {
        $token = $customTokenHeader;
    } elseif (!empty($_COOKIE['wm_auth_token'])) {
        $token = (string)$_COOKIE['wm_auth_token'];
        $fromCookie = true;
    }

    if ($token === '') {
        return null;
    }
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($fromCookie && $method !== 'GET' && $method !== 'HEAD' && !wmIsSameOriginMutation()) {
        return null;
    }

    $claims = wmVerifyAuthToken($token);
    if ($claims === null) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT * FROM "users" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
    $stmt->execute([':id' => (string)$claims['sub']]);
    $user = $stmt->fetch();
    if (!$user) {
        return null;
    }
    $status = (string)($user['status'] ?? 'actif');
    if ($status === 'suspendu' || $status === 'désactivé') {
        return null;
    }
    return ['user' => $user, 'token' => $token];
}
