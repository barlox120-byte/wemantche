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

$action = trim((string)($_GET['__action'] ?? ''));
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $pdo = getPdo();
    wmEnsureAuthAndMailTables($pdo);

    $auth = wmResolveAuthenticatedUser($pdo);
    if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
        sendJson(403, ['error' => 'Accès réservé aux administrateurs.']);
    }
    $adminUser = $auth['user'];

    if ($action === 'status' && $method === 'GET') {
        $campStmt = $pdo->query('SELECT * FROM "email_campaigns" WHERE ("deleted" = false OR "deleted" IS NULL) ORDER BY COALESCE("sent_at", "created_at") DESC LIMIT 200');
        $campaigns = [];
        foreach ($campStmt->fetchAll() as $row) {
            if (isset($row['recipient_emails']) && is_string($row['recipient_emails'])) {
                $row['recipient_emails'] = json_decode($row['recipient_emails'], true) ?: [];
            }
            $campaigns[] = $row;
        }
        $logStmt = $pdo->query('SELECT * FROM "email_logs" WHERE ("deleted" = false OR "deleted" IS NULL) ORDER BY COALESCE("sent_at", "created_at") DESC LIMIT 400');
        $logs = $logStmt->fetchAll();

        sendJson(200, [
            'smtp' => wmGetSmtpPublicInfo(),
            'campaigns' => $campaigns,
            'logs' => $logs,
        ]);
    }

    if ($action === 'test' && $method === 'POST') {
        $body = readMailJsonBody();
        $targetEmail = trim((string)($body['targetEmail'] ?? ''));
        if (!wmIsValidEmail($targetEmail)) {
            sendJson(400, ['error' => 'Adresse email de test invalide.']);
        }
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'SMTP_PASS non configuré dans les variables d’environnement serveur (.env / Secrets).']);
        }

        $appUrl = resolveSafeOrigin();
        $rendered = wmRenderBrandedEmail([
            'preheader' => 'Test de connexion SMTP WEMANTCHE REDACTION',
            'heading' => 'Test SMTP réussi depuis mail.wemantche.com',
            'greeting' => 'Bonjour ' . (string)($adminUser['name'] ?: 'Administrateur') . ',',
            'paragraphs' => [
                'Cet email confirme que votre passerelle SMTP (mail.wemantche.com, port 465 SSL/TLS) fonctionne correctement pour l’envoi des codes OTP, inscriptions, confirmations et campagnes.',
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

    if ($action === 'send-campaign' && $method === 'POST') {
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'SMTP_PASS non configuré dans les variables d’environnement serveur (.env / Secrets).']);
        }

        $body = readMailJsonBody();
        $subject = trim((string)($body['subject'] ?? ''));
        $bodyText = trim((string)($body['bodyText'] ?? ''));
        $audience = trim((string)($body['audience'] ?? 'all_clients'));
        $ctaLabel = trim((string)($body['ctaLabel'] ?? ''));
        $ctaUrl = trim((string)($body['ctaUrl'] ?? ''));
        $customEmailsInput = is_array($body['customEmails'] ?? null) ? $body['customEmails'] : [];

        if ($subject === '' || $bodyText === '') {
            sendJson(400, ['error' => 'Renseignez l’objet et le contenu du message.']);
        }

        $users = $pdo->query('SELECT "email", "name", "role", "status", "deleted" FROM "users" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $orders = $pdo->query('SELECT "customer_email", "customer_name", "status", "deleted" FROM "orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $customOrders = $pdo->query('SELECT "customer_email", "customer_name", "deleted" FROM "custom_orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();

        $recipientMap = [];
        $addRecipient = static function ($emailRaw, $nameRaw = '') use (&$recipientMap): void {
            $email = strtolower(trim((string)$emailRaw));
            if (!wmIsValidEmail($email)) {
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
        if ($audience === 'all_clients') {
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
            'preheader' => $subject,
            'heading' => $subject,
            'paragraphs' => $paragraphs,
            'ctaLabel' => $ctaLabel !== '' ? $ctaLabel : null,
            'ctaUrl' => $ctaUrl !== '' ? $ctaUrl : null,
        ]);

        $campaignId = makeId('email_campaigns');
        $nowMs = (int)round(microtime(true) * 1000);
        $recipientEmailsList = array_keys($recipientMap);
        $safeSubject = mb_substr($subject, 0, 220, 'UTF-8');
        $sentBy = (string)(($adminUser['email'] ?? '') ?: ($adminUser['name'] ?? 'admin'));

        $ins = $pdo->prepare('
            INSERT INTO "email_campaigns" (
                "id", "subject", "audience", "recipient_emails", "body_html", "body_text",
                "cta_label", "cta_url", "recipients_count", "sent_count", "failed_count",
                "status", "sent_by", "sent_at", "created_at", "updated_at", "deleted"
            ) VALUES (
                :id, :subject, :audience, CAST(:recipient_emails AS jsonb), :body_html, :body_text,
                :cta_label, :cta_url, :recipients_count, 0, 0,
                \'en cours\', :sent_by, :sent_at, :created_at, :updated_at, false
            )
        ');
        $ins->execute([
            ':id' => $campaignId,
            ':subject' => $safeSubject,
            ':audience' => $audience,
            ':recipient_emails' => json_encode($recipientEmailsList, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]',
            ':body_html' => $previewRendered['html'],
            ':body_text' => $bodyText,
            ':cta_label' => $ctaLabel,
            ':cta_url' => $ctaUrl,
            ':recipients_count' => count($recipientEmailsList),
            ':sent_by' => $sentBy,
            ':sent_at' => $nowMs,
            ':created_at' => $nowMs,
            ':updated_at' => $nowMs,
        ]);

        $sentCount = 0;
        $failedCount = 0;
        foreach ($recipientMap as $recEmail => $recName) {
            $rendered = wmRenderBrandedEmail([
                'preheader' => $subject,
                'heading' => $subject,
                'greeting' => $recName !== '' ? ('Bonjour ' . $recName . ',') : '',
                'paragraphs' => $paragraphs,
                'ctaLabel' => $ctaLabel !== '' ? $ctaLabel : null,
                'ctaUrl' => $ctaUrl !== '' ? $ctaUrl : null,
            ]);
            $res = wmSendEmail($pdo, [
                'to' => $recEmail,
                'toName' => $recName,
                'subject' => $subject,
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

        $campaignRow = [
            'id' => $campaignId,
            'subject' => $safeSubject,
            'audience' => $audience,
            'recipient_emails' => $recipientEmailsList,
            'recipients_count' => count($recipientEmailsList),
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
            'status' => $finalStatus,
            'sent_by' => $sentBy,
            'sent_at' => $doneMs,
        ];

        sendJson(200, [
            'campaign' => $campaignRow,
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

        sendJson(400, ['error' => 'Type d’événement inconnu.']);
    }

    sendJson(404, ['error' => 'Endpoint mail introuvable.']);
} catch (Throwable $e) {
    error_log('[mail.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur lors de la gestion des emails.']);
}
