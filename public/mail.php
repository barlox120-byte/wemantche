<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/mailer_lib.php';

function readMailJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function wmBindAndExecute(PDOStatement $stmt, array $typedValues): void {
    foreach ($typedValues as $param => $val) {
        if (is_bool($val)) {
            $stmt->bindValue($param, $val, PDO::PARAM_BOOL);
        } elseif (is_int($val)) {
            $stmt->bindValue($param, $val, PDO::PARAM_INT);
        } elseif ($val === null) {
            $stmt->bindValue($param, null, PDO::PARAM_NULL);
        } else {
            $stmt->bindValue($param, (string)$val, PDO::PARAM_STR);
        }
    }
    $stmt->execute();
}

function wmInsertCampaignRow(PDO $pdo, array $fields): void {
    $existing = wmGetExistingColumns($pdo, 'email_campaigns');
    $cols = [];
    $placeholders = [];
    $params = [];
    foreach ($fields as $col => $meta) {
        if (!empty($existing) && !isset($existing[$col])) {
            continue;
        }
        $cols[] = '"' . $col . '"';
        $placeholders[] = !empty($meta['jsonb']) ? ('CAST(:' . $col . ' AS jsonb)') : (':' . $col);
        $params[':' . $col] = $meta['value'];
    }
    $sql = sprintf('INSERT INTO "email_campaigns" (%s) VALUES (%s)', implode(', ', $cols), implode(', ', $placeholders));
    wmBindAndExecute($pdo->prepare($sql), $params);
}

function wmUpdateCampaignRow(PDO $pdo, string $id, array $fields): void {
    $existing = wmGetExistingColumns($pdo, 'email_campaigns');
    $sets = [];
    $params = [':__id' => $id];
    foreach ($fields as $col => $meta) {
        if (!empty($existing) && !isset($existing[$col])) {
            continue;
        }
        $sets[] = !empty($meta['jsonb'])
            ? sprintf('"%s" = CAST(:%s AS jsonb)', $col, $col)
            : sprintf('"%s" = :%s', $col, $col);
        $params[':' . $col] = $meta['value'];
    }
    if (empty($sets)) {
        return;
    }
    $sql = sprintf('UPDATE "email_campaigns" SET %s WHERE "id" = :__id', implode(', ', $sets));
    wmBindAndExecute($pdo->prepare($sql), $params);
}

$action = trim((string)($_GET['__action'] ?? ''));
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$isAdminVerified = false;

try {
    $pdo = getPdo();
    wmEnsureAuthAndMailTables($pdo);

    // Endpoint public : inscription newsletter depuis le footer / landing page
    if ($action === 'subscribe' && $method === 'POST') {
        $body = readMailJsonBody();
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 120, 'UTF-8');
        $source = mb_substr(trim((string)($body['source'] ?? 'footer')), 0, 40, 'UTF-8') ?: 'footer';

        if (!wmIsValidEmail($email)) {
            sendJson(400, ['error' => 'Veuillez saisir une adresse email valide.']);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $findStmt = $pdo->prepare('SELECT "id", "name", "status", "deleted" FROM "newsletter_subscribers" WHERE LOWER("email") = :email LIMIT 1');
        $findStmt->execute([':email' => $email]);
        $existing = $findStmt->fetch();

        if ($existing) {
            if (empty($existing['deleted']) && ($existing['status'] ?? '') === 'actif') {
                sendJson(200, [
                    'ok' => true,
                    'alreadySubscribed' => true,
                    'message' => 'Vous êtes déjà inscrit à notre newsletter.',
                ]);
            }
            $upd = $pdo->prepare('
                UPDATE "newsletter_subscribers"
                SET "status" = \'actif\', "deleted" = false, "name" = :name, "source" = :source, "subscribed_at" = :sa, "updated_at" = :ua
                WHERE "id" = :id
            ');
            $upd->execute([
                ':name' => $name !== '' ? $name : (string)($existing['name'] ?? ''),
                ':source' => $source,
                ':sa' => $nowMs,
                ':ua' => $nowMs,
                ':id' => $existing['id'],
            ]);
            try {
                wmSendNewsletterSubscribedEmail($pdo, $email, $name !== '' ? $name : (string)($existing['name'] ?? ''));
            } catch (Throwable $ignored) {
            }
            sendJson(200, [
                'ok' => true,
                'reactivated' => true,
                'message' => 'Votre abonnement à la newsletter a été réactivé !',
            ]);
        }

        $ins = $pdo->prepare('
            INSERT INTO "newsletter_subscribers" ("id", "email", "name", "source", "status", "subscribed_at", "created_at", "updated_at", "deleted")
            VALUES (:id, :email, :name, :source, \'actif\', :sa, :ca, :ua, false)
        ');
        $ins->execute([
            ':id' => makeId('newsletter_subscribers'),
            ':email' => $email,
            ':name' => $name,
            ':source' => $source,
            ':sa' => $nowMs,
            ':ca' => $nowMs,
            ':ua' => $nowMs,
        ]);
        try {
            wmSendNewsletterSubscribedEmail($pdo, $email, $name);
        } catch (Throwable $ignored) {
        }
        sendJson(201, [
            'ok' => true,
            'message' => 'Merci ! Vous êtes bien inscrit à notre newsletter.',
        ]);
    }

    if ($action === 'contact' && $method === 'POST') {
        $body = readMailJsonBody();
        $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 120, 'UTF-8');
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $subject = mb_substr(trim((string)($body['subject'] ?? 'Demande de support')), 0, 180, 'UTF-8');
        $message = mb_substr(trim((string)($body['message'] ?? '')), 0, 4000, 'UTF-8');
        $source = mb_substr(trim((string)($body['source'] ?? 'contact')), 0, 30, 'UTF-8');

        if (!wmIsValidEmail($email) || $message === '') {
            sendJson(400, ['error' => 'Email ou message invalide.']);
        }
        if (!wmIsSmtpConfigured()) {
            sendJson(200, ['ok' => false, 'skipped' => true]);
        }

        $res = wmSendContactNotificationEmails($pdo, $name, $email, $subject, $message, $source);
        sendJson(200, array_merge(['ok' => true], $res));
    }

    // Toutes les routes suivantes exigent une session administrateur
    $auth = wmResolveAuthenticatedUser($pdo);
    if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
        sendJson(403, ['error' => 'Accès réservé aux administrateurs.']);
    }
    $adminUser = $auth['user'];
    $isAdminVerified = true;

    if ($action === 'status' && $method === 'GET') {
        $toBool = static fn($v): bool => ($v === true || $v === 't' || $v === 'true' || $v === 1 || $v === '1');
        $toIntOrNull = static fn($v): ?int => ($v === null || $v === '' || !is_numeric($v)) ? null : (int)$v;
        $dbWarnings = [];

        $fetchRowsResilient = static function (string $table, string $primarySql, int $fallbackLimit, array $sortKeys) use ($pdo, $toBool, &$dbWarnings): array {
            try {
                return $pdo->query($primarySql)->fetchAll();
            } catch (Throwable $primaryErr) {
                try {
                    $fallbackRows = $pdo->query('SELECT * FROM "' . $table . '" LIMIT ' . $fallbackLimit)->fetchAll();
                    $filtered = [];
                    foreach ($fallbackRows as $r) {
                        if ($toBool($r['deleted'] ?? false)) {
                            continue;
                        }
                        $filtered[] = $r;
                    }
                    usort($filtered, static function (array $a, array $b) use ($sortKeys): int {
                        $tsA = 0;
                        foreach ($sortKeys as $k) {
                            if (isset($a[$k]) && is_numeric($a[$k])) {
                                $tsA = (int)$a[$k];
                                break;
                            }
                        }
                        $tsB = 0;
                        foreach ($sortKeys as $k) {
                            if (isset($b[$k]) && is_numeric($b[$k])) {
                                $tsB = (int)$b[$k];
                                break;
                            }
                        }
                        return $tsB <=> $tsA;
                    });
                    $dbWarnings[] = sprintf('Requête de repli utilisée pour %s (%s).', $table, (string)$primaryErr->getCode());
                    return $filtered;
                } catch (Throwable $fallbackErr) {
                    error_log('[mail.php status][' . $table . '] ' . $fallbackErr->getMessage());
                    $code = (string)$fallbackErr->getCode();
                    $snippet = function_exists('mb_substr') ? mb_substr($fallbackErr->getMessage(), 0, 140, 'UTF-8') : substr($fallbackErr->getMessage(), 0, 140);
                    $dbWarnings[] = sprintf('Table %s inaccessible (%s : %s).', $table, $code ?: 'SQL', $snippet);
                    return [];
                }
            }
        };

        $rawCampaigns = $fetchRowsResilient(
            'email_campaigns',
            'SELECT * FROM "email_campaigns" WHERE ("deleted" = false OR "deleted" IS NULL) ORDER BY COALESCE("sent_at", "updated_at", "created_at") DESC LIMIT 250',
            250,
            ['sent_at', 'updated_at', 'created_at']
        );
        $campaigns = [];
        foreach ($rawCampaigns as $row) {
            if (isset($row['recipient_emails']) && is_string($row['recipient_emails'])) {
                $row['recipient_emails'] = json_decode($row['recipient_emails'], true) ?: [];
            } elseif (!isset($row['recipient_emails']) || !is_array($row['recipient_emails'])) {
                $row['recipient_emails'] = [];
            }
            $row['recipients_count'] = (int)($row['recipients_count'] ?? 0);
            $row['sent_count'] = (int)($row['sent_count'] ?? 0);
            $row['failed_count'] = (int)($row['failed_count'] ?? 0);
            $row['sent_at'] = $toIntOrNull($row['sent_at'] ?? null);
            $row['created_at'] = $toIntOrNull($row['created_at'] ?? null);
            $row['updated_at'] = $toIntOrNull($row['updated_at'] ?? null);
            $row['deleted'] = $toBool($row['deleted'] ?? false);
            $campaigns[] = $row;
        }

        $rawLogs = $fetchRowsResilient(
            'email_logs',
            'SELECT * FROM "email_logs" WHERE ("deleted" = false OR "deleted" IS NULL) ORDER BY COALESCE("sent_at", "created_at") DESC LIMIT 400',
            400,
            ['sent_at', 'created_at']
        );
        $logs = [];
        foreach ($rawLogs as $row) {
            $row['sent_at'] = $toIntOrNull($row['sent_at'] ?? null);
            $row['created_at'] = $toIntOrNull($row['created_at'] ?? null);
            $row['updated_at'] = $toIntOrNull($row['updated_at'] ?? null);
            $row['deleted'] = $toBool($row['deleted'] ?? false);
            $logs[] = $row;
        }

        $rawSubs = $fetchRowsResilient(
            'newsletter_subscribers',
            'SELECT * FROM "newsletter_subscribers" WHERE ("deleted" = false OR "deleted" IS NULL) ORDER BY COALESCE("subscribed_at", "created_at") DESC LIMIT 2000',
            2000,
            ['subscribed_at', 'created_at']
        );
        $subscribers = [];
        foreach ($rawSubs as $row) {
            $row['subscribed_at'] = $toIntOrNull($row['subscribed_at'] ?? null);
            $row['created_at'] = $toIntOrNull($row['created_at'] ?? null);
            $row['updated_at'] = $toIntOrNull($row['updated_at'] ?? null);
            $row['deleted'] = $toBool($row['deleted'] ?? false);
            $subscribers[] = $row;
        }

        sendJson(200, [
            'smtp' => wmGetSmtpPublicInfo(),
            'campaigns' => $campaigns,
            'logs' => $logs,
            'subscribers' => $subscribers,
            'dbWarnings' => $dbWarnings,
        ]);
    }

    if ($action === 'test' && $method === 'POST') {
        $body = readMailJsonBody();
        $targetEmail = trim((string)($body['targetEmail'] ?? ''));
        if (!wmIsValidEmail($targetEmail)) {
            sendJson(400, ['error' => 'Adresse email de test invalide.']);
        }
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).']);
        }

        $appUrl = resolveSafeOrigin();
        $smtpCfg = wmGetSmtpConfig();
        $tlsMode = $smtpCfg['secure'] ? 'SSL/TLS' : 'STARTTLS';
        $rendered = wmRenderBrandedEmail([
            'preheader' => 'Test de connexion SMTP WEMANTCHE REDACTION',
            'heading' => 'Test SMTP réussi depuis ' . $smtpCfg['host'],
            'greeting' => 'Bonjour ' . (string)($adminUser['name'] ?: 'Administrateur') . ',',
            'paragraphs' => [
                sprintf(
                    'Cet email confirme que votre passerelle SMTP (%s, port %d %s) fonctionne correctement pour l’envoi des codes OTP, inscriptions, confirmations et campagnes.',
                    $smtpCfg['host'],
                    $smtpCfg['port'],
                    $tlsMode
                ),
            ],
            'ctaLabel' => 'Retour à l’administration',
            'ctaUrl' => $appUrl . '/admin',
        ]);

        $res = wmSendEmail($pdo, [
            'to' => $targetEmail,
            'subject' => 'Test SMTP — WEMANTCHE REDACTION',
            'template' => 'test',
            'html' => $rendered['html'],
            'text' => $rendered['text'],
        ]);

        if (empty($res['sent'])) {
            sendJson(502, ['error' => $res['error'] ?? 'Échec de l’envoi de test.']);
        }
        sendJson(200, ['ok' => true, 'messageId' => $res['messageId'] ?? '']);
    }

    if ($action === 'test-campaign' && $method === 'POST') {
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).']);
        }
        $body = readMailJsonBody();
        $targetEmail = strtolower(trim((string)($body['targetEmail'] ?? ($adminUser['email'] ?? ''))));
        $subject = trim((string)($body['subject'] ?? ''));
        $preheader = trim((string)($body['preheader'] ?? ''));
        $heading = trim((string)($body['heading'] ?? ''));
        $bannerUrl = wmSanitizeCtaUrl((string)($body['bannerUrl'] ?? ''), resolveSafeOrigin());
        $bodyText = trim((string)($body['bodyText'] ?? ''));
        $ctaLabel = trim((string)($body['ctaLabel'] ?? ''));
        $ctaUrl = wmSanitizeCtaUrl((string)($body['ctaUrl'] ?? ''), resolveSafeOrigin());

        if (!wmIsValidEmail($targetEmail)) {
            sendJson(400, ['error' => 'Adresse email de test invalide.']);
        }
        if ($subject === '' || $bodyText === '') {
            sendJson(400, ['error' => 'Renseignez l’objet et le contenu du message.']);
        }

        $sampleName = (string)(($adminUser['name'] ?? '') ?: 'Client');
        $finalSubject = mb_substr('[TEST] ' . wmInterpolateCampaignTokens($subject, $sampleName, $targetEmail), 0, 220, 'UTF-8');
        $finalHeading = wmInterpolateCampaignTokens($heading !== '' ? $heading : $subject, $sampleName, $targetEmail);
        $finalPreheader = wmInterpolateCampaignTokens($preheader !== '' ? $preheader : $subject, $sampleName, $targetEmail);
        $interpolatedBody = wmInterpolateCampaignTokens($bodyText, $sampleName, $targetEmail);
        $paragraphs = array_values(array_filter(array_map('trim', preg_split('/\R{2,}/', $interpolatedBody) ?: []), static fn($p) => $p !== ''));

        $rendered = wmRenderBrandedEmail([
            'preheader' => $finalPreheader,
            'heading' => $finalHeading,
            'bannerUrl' => $bannerUrl,
            'greeting' => 'Bonjour ' . $sampleName . ',',
            'paragraphs' => $paragraphs,
            'ctaLabel' => $ctaLabel,
            'ctaUrl' => $ctaUrl,
        ]);

        $res = wmSendEmail($pdo, [
            'to' => $targetEmail,
            'toName' => $sampleName,
            'subject' => $finalSubject,
            'template' => 'campaign_test',
            'html' => $rendered['html'],
            'text' => $rendered['text'],
        ]);
        if (empty($res['sent'])) {
            sendJson(502, ['error' => $res['error'] ?? 'Échec de l’envoi d’aperçu.']);
        }
        sendJson(200, ['ok' => true, 'sentTo' => $targetEmail]);
    }

    if ($action === 'save-draft' && $method === 'POST') {
        $body = readMailJsonBody();
        $draftId = trim((string)($body['draftId'] ?? ''));
        $subject = trim((string)($body['subject'] ?? ''));
        $preheader = trim((string)($body['preheader'] ?? ''));
        $heading = trim((string)($body['heading'] ?? ''));
        $bannerUrl = wmSanitizeCtaUrl((string)($body['bannerUrl'] ?? ''), '');
        $campaignType = trim((string)($body['campaignType'] ?? 'marketing')) ?: 'marketing';
        $audience = trim((string)($body['audience'] ?? 'all_clients'));
        $bodyText = trim((string)($body['bodyText'] ?? ''));
        $ctaLabel = trim((string)($body['ctaLabel'] ?? ''));
        $ctaUrl = wmSanitizeCtaUrl((string)($body['ctaUrl'] ?? ''), '');
        $rawCustom = is_array($body['customEmails'] ?? null) ? $body['customEmails'] : [];
        $customEmails = [];
        foreach ($rawCustom as $ce) {
            $clean = strtolower(trim((string)$ce));
            if (wmIsValidEmail($clean)) {
                $customEmails[] = $clean;
            }
        }
        $customEmails = array_values(array_unique($customEmails));

        if ($subject === '') {
            sendJson(400, ['error' => 'Renseignez au moins l’objet pour enregistrer le brouillon.']);
        }

        $paragraphs = array_values(array_filter(array_map('trim', preg_split('/\R{2,}/', $bodyText) ?: []), static fn($p) => $p !== ''));
        $rendered = wmRenderBrandedEmail([
            'preheader' => $preheader !== '' ? $preheader : $subject,
            'heading' => $heading !== '' ? $heading : $subject,
            'bannerUrl' => $bannerUrl,
            'paragraphs' => $paragraphs,
            'ctaLabel' => $ctaLabel,
            'ctaUrl' => $ctaUrl,
        ]);

        $nowMs = (int)round(microtime(true) * 1000);
        $sentBy = (string)(($adminUser['email'] ?? '') ?: ($adminUser['name'] ?? 'admin'));
        $safeSubject = mb_substr($subject, 0, 220, 'UTF-8');
        $safePreheader = mb_substr($preheader, 0, 220, 'UTF-8');
        $safeHeading = mb_substr($heading, 0, 220, 'UTF-8');
        $emailsJson = json_encode($customEmails, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]';

        $campaignPayload = [
            'subject' => ['value' => $safeSubject],
            'preheader' => ['value' => $safePreheader],
            'heading' => ['value' => $safeHeading],
            'banner_url' => ['value' => $bannerUrl],
            'campaign_type' => ['value' => $campaignType],
            'audience' => ['value' => $audience],
            'recipient_emails' => ['value' => $emailsJson, 'jsonb' => true],
            'body_html' => ['value' => $rendered['html']],
            'body_text' => ['value' => $bodyText],
            'cta_label' => ['value' => $ctaLabel],
            'cta_url' => ['value' => $ctaUrl],
            'recipients_count' => ['value' => count($customEmails)],
            'sent_by' => ['value' => $sentBy],
            'updated_at' => ['value' => $nowMs],
        ];

        if ($draftId !== '') {
            $chk = $pdo->prepare('SELECT "id", "status", "deleted" FROM "email_campaigns" WHERE "id" = :id LIMIT 1');
            $chk->execute([':id' => $draftId]);
            $ex = $chk->fetch();
            if ($ex && empty($ex['deleted']) && ($ex['status'] ?? '') === 'brouillon') {
                wmUpdateCampaignRow($pdo, $draftId, $campaignPayload);
                sendJson(200, ['ok' => true, 'campaign' => ['id' => $draftId, 'subject' => $safeSubject, 'status' => 'brouillon']]);
            }
        }

        $newId = makeId('email_campaigns');
        wmInsertCampaignRow($pdo, array_merge(
            ['id' => ['value' => $newId]],
            $campaignPayload,
            [
                'sent_count' => ['value' => 0],
                'failed_count' => ['value' => 0],
                'status' => ['value' => 'brouillon'],
                'created_at' => ['value' => $nowMs],
                'deleted' => ['value' => false],
            ]
        ));
        sendJson(200, ['ok' => true, 'campaign' => ['id' => $newId, 'subject' => $safeSubject, 'status' => 'brouillon']]);
    }

    if ($action === 'delete-campaign' && $method === 'POST') {
        $body = readMailJsonBody();
        $id = trim((string)($body['id'] ?? ''));
        if ($id === '') {
            sendJson(400, ['error' => 'Identifiant campagne manquant.']);
        }
        $upd = $pdo->prepare('UPDATE "email_campaigns" SET "deleted" = true, "updated_at" = :ua WHERE "id" = :id');
        $upd->execute([':ua' => (int)round(microtime(true) * 1000), ':id' => $id]);
        if ($upd->rowCount() === 0) {
            sendJson(404, ['error' => 'Campagne introuvable.']);
        }
        sendJson(200, ['ok' => true]);
    }

    if ($action === 'subscriber' && $method === 'POST') {
        $body = readMailJsonBody();
        $subAction = trim((string)($body['action'] ?? ''));
        $nowMs = (int)round(microtime(true) * 1000);

        if ($subAction === 'add') {
            $email = strtolower(trim((string)($body['email'] ?? '')));
            $name = mb_substr(trim((string)($body['name'] ?? '')), 0, 120, 'UTF-8');
            if (!wmIsValidEmail($email)) {
                sendJson(400, ['error' => 'Adresse email invalide.']);
            }
            $find = $pdo->prepare('SELECT "id", "name" FROM "newsletter_subscribers" WHERE LOWER("email") = :email LIMIT 1');
            $find->execute([':email' => $email]);
            $ex = $find->fetch();
            if ($ex) {
                $upd = $pdo->prepare('UPDATE "newsletter_subscribers" SET "status" = \'actif\', "deleted" = false, "name" = :name, "subscribed_at" = :sa, "updated_at" = :ua WHERE "id" = :id');
                $upd->execute([
                    ':name' => $name !== '' ? $name : (string)($ex['name'] ?? ''),
                    ':sa' => $nowMs,
                    ':ua' => $nowMs,
                    ':id' => $ex['id'],
                ]);
                sendJson(200, ['ok' => true]);
            }
            $ins = $pdo->prepare('INSERT INTO "newsletter_subscribers" ("id", "email", "name", "source", "status", "subscribed_at", "created_at", "updated_at", "deleted") VALUES (:id, :email, :name, \'admin\', \'actif\', :sa, :ca, :ua, false)');
            $ins->execute([
                ':id' => makeId('newsletter_subscribers'),
                ':email' => $email,
                ':name' => $name,
                ':sa' => $nowMs,
                ':ca' => $nowMs,
                ':ua' => $nowMs,
            ]);
            sendJson(200, ['ok' => true]);
        }

        if ($subAction === 'toggle') {
            $id = trim((string)($body['id'] ?? ''));
            $find = $pdo->prepare('SELECT "id", "status", "deleted" FROM "newsletter_subscribers" WHERE "id" = :id LIMIT 1');
            $find->execute([':id' => $id]);
            $ex = $find->fetch();
            if (!$ex || !empty($ex['deleted'])) {
                sendJson(404, ['error' => 'Abonné introuvable.']);
            }
            $nextStatus = ($ex['status'] ?? '') === 'actif' ? 'désabonné' : 'actif';
            $upd = $pdo->prepare('UPDATE "newsletter_subscribers" SET "status" = :st, "updated_at" = :ua WHERE "id" = :id');
            $upd->execute([':st' => $nextStatus, ':ua' => $nowMs, ':id' => $id]);
            sendJson(200, ['ok' => true, 'status' => $nextStatus]);
        }

        if ($subAction === 'delete') {
            $id = trim((string)($body['id'] ?? ''));
            $upd = $pdo->prepare('UPDATE "newsletter_subscribers" SET "deleted" = true, "updated_at" = :ua WHERE "id" = :id');
            $upd->execute([':ua' => $nowMs, ':id' => $id]);
            if ($upd->rowCount() === 0) {
                sendJson(404, ['error' => 'Abonné introuvable.']);
            }
            sendJson(200, ['ok' => true]);
        }

        sendJson(400, ['error' => 'Action invalide.']);
    }

    if ($action === 'send-campaign' && $method === 'POST') {
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'SMTP_PASSWORD non configuré dans les variables d’environnement serveur (.env / Secrets).']);
        }
        @set_time_limit(180);
        @ignore_user_abort(true);

        $body = readMailJsonBody();
        $draftId = trim((string)($body['draftId'] ?? ''));
        $subject = trim((string)($body['subject'] ?? ''));
        $preheader = trim((string)($body['preheader'] ?? ''));
        $heading = trim((string)($body['heading'] ?? ''));
        $bannerUrl = wmSanitizeCtaUrl((string)($body['bannerUrl'] ?? ''), '');
        $campaignType = trim((string)($body['campaignType'] ?? 'marketing')) ?: 'marketing';
        $bodyText = trim((string)($body['bodyText'] ?? ''));
        $audience = trim((string)($body['audience'] ?? 'all_clients'));
        $ctaLabel = trim((string)($body['ctaLabel'] ?? ''));
        $ctaUrl = wmSanitizeCtaUrl((string)($body['ctaUrl'] ?? ''), '');
        $customEmailsInput = is_array($body['customEmails'] ?? null) ? $body['customEmails'] : [];
        $excludeEmailsInput = is_array($body['excludeEmails'] ?? null) ? $body['excludeEmails'] : [];

        if ($subject === '' || $bodyText === '') {
            sendJson(400, ['error' => 'Renseignez l’objet et le contenu du message.']);
        }

        $users = $pdo->query('SELECT "email", "name", "role", "status", "deleted" FROM "users" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $orders = $pdo->query('SELECT "customer_email", "customer_name", "status", "deleted" FROM "orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $customOrders = $pdo->query('SELECT "customer_email", "customer_name", "deleted" FROM "custom_orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $subscribers = [];
        try {
            $subscribers = $pdo->query('SELECT "email", "name", "status", "deleted" FROM "newsletter_subscribers" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        } catch (Throwable $subErr) {
            if ($audience === 'newsletter') {
                throw $subErr;
            }
        }

        $excludedSet = [];
        foreach ($excludeEmailsInput as $exRaw) {
            $em = strtolower(trim((string)$exRaw));
            if ($em !== '') {
                $excludedSet[$em] = true;
            }
        }

        $recipientMap = [];
        $addRecipient = static function ($emailRaw, $nameRaw = '') use (&$recipientMap, $excludedSet): void {
            $email = strtolower(trim((string)$emailRaw));
            if (!wmIsValidEmail($email) || isset($excludedSet[$email])) {
                return;
            }
            $name = trim((string)$nameRaw);
            if (!isset($recipientMap[$email]) || ($name !== '' && $recipientMap[$email] === '')) {
                $recipientMap[$email] = $name;
            }
        };

        $buyerEmails = [];
        foreach ($orders as $o) {
            if (($o['status'] ?? '') === 'payée' && !empty($o['customer_email'])) {
                $buyerEmails[strtolower(trim((string)$o['customer_email']))] = true;
            }
        }
        $customBuyerEmails = [];
        foreach ($customOrders as $co) {
            if (!empty($co['customer_email'])) {
                $customBuyerEmails[strtolower(trim((string)$co['customer_email']))] = true;
            }
        }

        $adminRoles = wmAdminRoles();
        if ($audience === 'everyone') {
            foreach ($users as $u) {
                if (($u['status'] ?? '') !== 'suspendu' && ($u['status'] ?? '') !== 'désactivé' && !in_array((string)($u['role'] ?? ''), $adminRoles, true)) {
                    $addRecipient($u['email'] ?? '', $u['name'] ?? '');
                }
            }
            foreach ($orders as $o) {
                $addRecipient($o['customer_email'] ?? '', $o['customer_name'] ?? '');
            }
            foreach ($customOrders as $co) {
                $addRecipient($co['customer_email'] ?? '', $co['customer_name'] ?? '');
            }
            foreach ($subscribers as $sub) {
                if (($sub['status'] ?? '') === 'actif') {
                    $addRecipient($sub['email'] ?? '', $sub['name'] ?? '');
                }
            }
        } elseif ($audience === 'all_clients') {
            foreach ($users as $u) {
                if (($u['status'] ?? '') !== 'suspendu' && ($u['status'] ?? '') !== 'désactivé' && !in_array((string)($u['role'] ?? ''), $adminRoles, true)) {
                    $addRecipient($u['email'] ?? '', $u['name'] ?? '');
                }
            }
            foreach ($orders as $o) {
                $addRecipient($o['customer_email'] ?? '', $o['customer_name'] ?? '');
            }
            foreach ($customOrders as $co) {
                $addRecipient($co['customer_email'] ?? '', $co['customer_name'] ?? '');
            }
        } elseif ($audience === 'newsletter') {
            foreach ($subscribers as $sub) {
                if (($sub['status'] ?? '') === 'actif') {
                    $addRecipient($sub['email'] ?? '', $sub['name'] ?? '');
                }
            }
        } elseif ($audience === 'catalog_buyers') {
            foreach ($orders as $o) {
                if (($o['status'] ?? '') === 'payée') {
                    $addRecipient($o['customer_email'] ?? '', $o['customer_name'] ?? '');
                }
            }
        } elseif ($audience === 'custom_buyers') {
            foreach ($customOrders as $co) {
                $addRecipient($co['customer_email'] ?? '', $co['customer_name'] ?? '');
            }
        } elseif ($audience === 'prospects') {
            foreach ($users as $u) {
                if (($u['status'] ?? '') !== 'suspendu' && !in_array((string)($u['role'] ?? ''), $adminRoles, true)) {
                    $em = strtolower(trim((string)($u['email'] ?? '')));
                    if ($em !== '' && !isset($buyerEmails[$em]) && !isset($customBuyerEmails[$em])) {
                        $addRecipient($em, $u['name'] ?? '');
                    }
                }
            }
        } elseif ($audience === 'admins') {
            foreach ($users as $u) {
                if (in_array((string)($u['role'] ?? ''), $adminRoles, true)) {
                    $addRecipient($u['email'] ?? '', $u['name'] ?? '');
                }
            }
        } elseif ($audience === 'custom_list') {
            foreach ($customEmailsInput as $raw) {
                $addRecipient($raw, '');
            }
        }

        if ($audience !== 'custom_list' && !empty($customEmailsInput)) {
            foreach ($customEmailsInput as $raw) {
                $addRecipient($raw, '');
            }
        }

        if (empty($recipientMap)) {
            sendJson(400, ['error' => 'Aucun destinataire valide trouvé pour cette audience.']);
        }

        $paragraphs = array_values(array_filter(array_map('trim', preg_split('/\R{2,}/', $bodyText) ?: []), static fn($p) => $p !== ''));
        $previewRendered = wmRenderBrandedEmail([
            'preheader' => $preheader !== '' ? $preheader : $subject,
            'heading' => $heading !== '' ? $heading : $subject,
            'bannerUrl' => $bannerUrl,
            'paragraphs' => $paragraphs,
            'ctaLabel' => $ctaLabel,
            'ctaUrl' => $ctaUrl,
        ]);

        $nowMs = (int)round(microtime(true) * 1000);
        $recipientEmailsList = array_keys($recipientMap);
        $safeSubject = mb_substr($subject, 0, 220, 'UTF-8');
        $safePreheader = mb_substr($preheader, 0, 220, 'UTF-8');
        $safeHeading = mb_substr($heading, 0, 220, 'UTF-8');
        $sentBy = (string)(($adminUser['email'] ?? '') ?: ($adminUser['name'] ?? 'admin'));
        $emailsJson = json_encode($recipientEmailsList, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]';

        $campaignFields = [
            'subject' => ['value' => $safeSubject],
            'preheader' => ['value' => $safePreheader],
            'heading' => ['value' => $safeHeading],
            'banner_url' => ['value' => $bannerUrl],
            'campaign_type' => ['value' => $campaignType],
            'audience' => ['value' => $audience],
            'recipient_emails' => ['value' => $emailsJson, 'jsonb' => true],
            'body_html' => ['value' => $previewRendered['html']],
            'body_text' => ['value' => $bodyText],
            'cta_label' => ['value' => $ctaLabel],
            'cta_url' => ['value' => $ctaUrl],
            'recipients_count' => ['value' => count($recipientEmailsList)],
            'status' => ['value' => 'en cours'],
            'sent_by' => ['value' => $sentBy],
            'sent_at' => ['value' => $nowMs],
            'updated_at' => ['value' => $nowMs],
        ];

        $campaignId = '';
        if ($draftId !== '') {
            $chk = $pdo->prepare('SELECT "id", "status", "deleted" FROM "email_campaigns" WHERE "id" = :id LIMIT 1');
            $chk->execute([':id' => $draftId]);
            $ex = $chk->fetch();
            if ($ex && empty($ex['deleted']) && ($ex['status'] ?? '') === 'brouillon') {
                $campaignId = $draftId;
                wmUpdateCampaignRow($pdo, $campaignId, $campaignFields);
            }
        }

        if ($campaignId === '') {
            $campaignId = makeId('email_campaigns');
            wmInsertCampaignRow($pdo, array_merge(
                ['id' => ['value' => $campaignId]],
                $campaignFields,
                [
                    'sent_count' => ['value' => 0],
                    'failed_count' => ['value' => 0],
                    'created_at' => ['value' => $nowMs],
                    'deleted' => ['value' => false],
                ]
            ));
        }

        $bodyUsesNomToken = (bool)preg_match('/\{\{\s*nom\s*\}\}/i', $bodyText);
        $sentCount = 0;
        $failedCount = 0;
        $smtpSession = null;
        try {
            foreach ($recipientMap as $recEmail => $recName) {
                $persSubject = mb_substr(wmInterpolateCampaignTokens($subject, $recName, $recEmail), 0, 220, 'UTF-8');
                $persHeading = wmInterpolateCampaignTokens($heading !== '' ? $heading : $subject, $recName, $recEmail);
                $persPreheader = wmInterpolateCampaignTokens($preheader !== '' ? $preheader : $subject, $recName, $recEmail);
                $persBody = wmInterpolateCampaignTokens($bodyText, $recName, $recEmail);
                $persParagraphs = array_values(array_filter(array_map('trim', preg_split('/\R{2,}/', $persBody) ?: []), static fn($p) => $p !== ''));

                $rendered = wmRenderBrandedEmail([
                    'preheader' => $persPreheader,
                    'heading' => $persHeading,
                    'bannerUrl' => $bannerUrl,
                    'greeting' => (!$bodyUsesNomToken && $recName !== '') ? ('Bonjour ' . $recName . ',') : '',
                    'paragraphs' => $persParagraphs,
                    'ctaLabel' => $ctaLabel,
                    'ctaUrl' => $ctaUrl,
                ]);
                $res = wmSendEmailOnSession($pdo, $smtpSession, [
                    'to' => $recEmail,
                    'toName' => $recName,
                    'subject' => $persSubject,
                    'template' => 'campaign',
                    'html' => $rendered['html'],
                    'text' => $rendered['text'],
                    'campaignId' => $campaignId,
                ]);
                if (!empty($res['sent'])) {
                    $sentCount++;
                } else {
                    $failedCount++;
                }
            }
        } finally {
            wmCloseSmtpSession($smtpSession);
        }

        $finalStatus = $failedCount === 0 ? 'envoyée' : ($sentCount === 0 ? 'échec' : 'partielle');
        $doneMs = (int)round(microtime(true) * 1000);
        $upd = $pdo->prepare('
            UPDATE "email_campaigns"
            SET "sent_count" = :sc, "failed_count" = :fc, "status" = :st, "sent_at" = :sa, "updated_at" = :ua
            WHERE "id" = :id
        ');
        $upd->execute([
            ':sc' => $sentCount,
            ':fc' => $failedCount,
            ':st' => $finalStatus,
            ':sa' => $doneMs,
            ':ua' => $doneMs,
            ':id' => $campaignId,
        ]);

        try {
            $logStmt = $pdo->prepare('
                INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
                VALUES (:id, :ae, \'Campagne email\', :target, :details, :ts, :c, :u, false)
            ');
            $logStmt->execute([
                ':id' => makeId('admin_logs'),
                ':ae' => $sentBy,
                ':target' => $campaignId,
                ':details' => sprintf('%s · %d/%d envoyé(s)', $subject, $sentCount, count($recipientEmailsList)),
                ':ts' => $doneMs,
                ':c' => $doneMs,
                ':u' => $doneMs,
            ]);
        } catch (Throwable $ignored) {
        }

        sendJson(200, [
            'campaign' => [
                'id' => $campaignId,
                'subject' => $safeSubject,
                'audience' => $audience,
                'campaign_type' => $campaignType,
                'recipient_emails' => $recipientEmailsList,
                'recipients_count' => count($recipientEmailsList),
                'sent_count' => $sentCount,
                'failed_count' => $failedCount,
                'status' => $finalStatus,
                'sent_by' => $sentBy,
                'sent_at' => $doneMs,
            ],
            'sentCount' => $sentCount,
            'failedCount' => $failedCount,
            'totalRecipients' => count($recipientEmailsList),
        ]);
    }

    if ($action === 'notify-event' && $method === 'POST') {
        if (!wmIsSmtpConfigured()) {
            sendJson(200, ['ok' => false, 'skipped' => true]);
        }
        $body = readMailJsonBody();
        $eventType = trim((string)($body['eventType'] ?? ''));
        $to = trim((string)($body['to'] ?? ''));
        $name = trim((string)($body['name'] ?? ''));
        if (!wmIsValidEmail($to)) {
            sendJson(200, ['ok' => false, 'skipped' => true]);
        }
        $appUrl = resolveSafeOrigin();

        if ($eventType === 'delivery_ready') {
            $orderNumber = (string)($body['orderNumber'] ?? '');
            $docType = (string)($body['docType'] ?? '');
            $fileName = (string)($body['fileName'] ?? '');
            $rows = [
                ['label' => 'Commande', 'value' => $orderNumber ?: '—'],
                ['label' => 'Document', 'value' => $docType ?: 'Sur mesure'],
            ];
            if ($fileName !== '') {
                $rows[] = ['label' => 'Fichier livré', 'value' => $fileName];
            }
            $rendered = wmRenderBrandedEmail([
                'preheader' => 'Votre document ' . $orderNumber . ' est prêt',
                'heading' => 'Votre document final est disponible !',
                'greeting' => 'Bonjour ' . ($name ?: 'Client') . ',',
                'paragraphs' => [
                    'Bonne nouvelle : la rédaction de votre commande ' . $orderNumber . ' (' . ($docType ?: 'document sur mesure') . ') est terminée.',
                    'Connectez-vous à votre espace client pour télécharger votre fichier livré.',
                ],
                'infoRows' => $rows,
                'ctaLabel' => 'Télécharger mon document',
                'ctaUrl' => $appUrl . '/espace-client',
            ]);
            $res = wmSendEmail($pdo, [
                'to' => $to,
                'toName' => $name,
                'subject' => 'Votre document est prêt — ' . ($orderNumber ?: 'WEMANTCHE'),
                'template' => 'delivery_ready',
                'html' => $rendered['html'],
                'text' => $rendered['text'],
            ]);
            sendJson(200, ['ok' => !empty($res['sent'])]);
        }

        if ($eventType === 'support_reply') {
            $subjectText = (string)($body['subject'] ?? 'Votre message support');
            $replyBody = (string)($body['replyBody'] ?? '');
            $rendered = wmRenderBrandedEmail([
                'preheader' => 'Réponse de l’équipe WEMANTCHE : ' . $subjectText,
                'heading' => 'Réponse à votre demande : ' . $subjectText,
                'greeting' => 'Bonjour ' . ($name ?: 'Client') . ',',
                'paragraphs' => [
                    'Notre équipe vient de répondre à votre message :',
                    $replyBody,
                ],
                'ctaLabel' => 'Voir la conversation',
                'ctaUrl' => $appUrl . '/espace-client',
            ]);
            $res = wmSendEmail($pdo, [
                'to' => $to,
                'toName' => $name,
                'subject' => 'Re : ' . $subjectText . ' — WEMANTCHE REDACTION',
                'template' => 'support_reply',
                'html' => $rendered['html'],
                'text' => $rendered['text'],
            ]);
            sendJson(200, ['ok' => !empty($res['sent'])]);
        }

        if ($eventType === 'custom_status') {
            $orderNumber = (string)($body['orderNumber'] ?? '');
            $statusLabel = (string)($body['statusLabel'] ?? '');
            $priceLabel = (string)($body['priceLabel'] ?? '');
            $rows = [
                ['label' => 'Commande', 'value' => $orderNumber ?: '—'],
                ['label' => 'Nouveau statut', 'value' => $statusLabel ?: '—'],
            ];
            if ($priceLabel !== '') {
                $rows[] = ['label' => 'Tarif', 'value' => $priceLabel];
            }
            $rendered = wmRenderBrandedEmail([
                'preheader' => 'Mise à jour de votre commande ' . $orderNumber,
                'heading' => 'Mise à jour commande ' . $orderNumber,
                'greeting' => 'Bonjour ' . ($name ?: 'Client') . ',',
                'paragraphs' => [
                    'Le statut de votre commande sur mesure ' . $orderNumber . ' est désormais : ' . $statusLabel . '.',
                ],
                'infoRows' => $rows,
                'ctaLabel' => 'Suivre dans mon espace client',
                'ctaUrl' => $appUrl . '/espace-client',
            ]);
            $res = wmSendEmail($pdo, [
                'to' => $to,
                'toName' => $name,
                'subject' => 'Commande ' . $orderNumber . ' — ' . $statusLabel,
                'template' => 'custom_status',
                'html' => $rendered['html'],
                'text' => $rendered['text'],
            ]);
            sendJson(200, ['ok' => !empty($res['sent'])]);
        }

        if ($eventType === 'writer_assigned') {
            $res = wmSendWriterAssignmentEmail($pdo, [
                'to' => $to,
                'name' => $name,
                'orderNumber' => (string)($body['orderNumber'] ?? ''),
                'docType' => (string)($body['docType'] ?? ''),
                'subjectTitle' => (string)($body['subjectTitle'] ?? ''),
                'deadline' => (string)($body['deadline'] ?? ''),
            ]);
            sendJson(200, ['ok' => !empty($res['sent'])]);
        }

        sendJson(400, ['error' => 'Type d’événement inconnu.']);
    }

    sendJson(404, ['error' => 'Endpoint mail introuvable.']);
} catch (Throwable $e) {
    error_log('[mail.php] Error: ' . $e->getMessage());
    $msg = $e->getMessage();
    if ($e instanceof PDOException && ((string)$e->getCode() === '42P01' || stripos($msg, 'does not exist') !== false || stripos($msg, 'n\'existe pas') !== false)) {
        sendJson(500, ['error' => 'Tables email PostgreSQL absentes (email_campaigns / email_logs / newsletter_subscribers). Vérifiez les droits CREATE TABLE de PGUSER ou exécutez la migration SQL.']);
    }
    if ($isAdminVerified) {
        $cleaned = preg_replace('/(password|passwd|pwd|secret|dsn)=[^\s;]+/i', '$1=***', $msg) ?? $msg;
        $safeMsg = function_exists('mb_substr') ? mb_substr($cleaned, 0, 220, 'UTF-8') : substr($cleaned, 0, 220);
        sendJson(500, ['error' => sprintf('Erreur serveur messagerie (%s) : %s', (string)$e->getCode() ?: 'ERR', $safeMsg)]);
    }
    sendJson(500, ['error' => 'Erreur serveur lors de la gestion des emails.']);
}
