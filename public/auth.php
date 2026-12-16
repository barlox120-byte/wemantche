<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/mailer_lib.php';

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function findUserByIdentifier(PDO $pdo, string $identifier): ?array {
    $clean = strtolower(trim($identifier));
    if ($clean === '') {
        return null;
    }
    $stmt = $pdo->prepare('SELECT * FROM "users" WHERE LOWER("email") = :email AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
    $stmt->execute([':email' => $clean]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function resolveOtpDeliveryEmail(array $user): string {
    $email = trim((string)($user['email'] ?? ''));
    if (wmIsValidEmail($email)) {
        return $email;
    }
    if (in_array((string)($user['role'] ?? ''), wmAdminRoles(), true)) {
        $cfg = wmGetSmtpConfig();
        if (wmIsValidEmail($cfg['user'])) {
            return $cfg['user'];
        }
    }
    return '';
}

function hashOtpCode(string $code, string $userId): string {
    return hash('sha256', $userId . '::' . $code);
}

function verifyOtpCodeHash(string $code, string $userId, string $expectedHex): bool {
    if (!preg_match('/^\d{6}$/', $code) || !preg_match('/^[a-f0-9]{64}$/i', $expectedHex)) {
        return false;
    }
    return hash_equals(strtolower($expectedHex), hashOtpCode($code, $userId));
}

function createOtpRow(PDO $pdo, string $userId, string $email, string $purpose, string $codeHash, int $expiresAtMs): array {
    $id = makeId('auth_otps');
    $nowMs = (int)round(microtime(true) * 1000);
    $stmt = $pdo->prepare('
        INSERT INTO "auth_otps" (
            "id", "user_id", "email", "purpose", "code_hash", "attempts", "consumed", "expires_at", "created_at", "updated_at", "deleted"
        ) VALUES (
            :id, :user_id, :email, :purpose, :code_hash, 0, false, :expires_at, :created_at, :updated_at, false
        )
    ');
    $stmt->execute([
        ':id' => $id,
        ':user_id' => $userId,
        ':email' => strtolower($email),
        ':purpose' => $purpose,
        ':code_hash' => $codeHash,
        ':expires_at' => $expiresAtMs,
        ':created_at' => $nowMs,
        ':updated_at' => $nowMs,
    ]);
    return ['id' => $id, 'created_at' => $nowMs];
}

function sendLoginOtpForUser(PDO $pdo, array $user, string $targetEmail): array {
    $code = (string)random_int(100000, 999999);
    $ttlMs = 10 * 60 * 1000;
    $otpRow = createOtpRow(
        $pdo,
        (string)$user['id'],
        $targetEmail,
        'login',
        hashOtpCode($code, (string)$user['id']),
        (int)round(microtime(true) * 1000) + $ttlMs
    );
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Votre code de connexion OTP WEMANTCHE : ' . $code,
        'heading' => 'Votre code de vérification à la connexion',
        'greeting' => 'Bonjour ' . (string)($user['name'] ?: 'cher utilisateur') . ',',
        'paragraphs' => [
            'Une tentative de connexion à votre espace WEMANTCHE REDACTION vient d’être effectuée.',
            'Saisissez le code à usage unique ci-dessous pour finaliser votre connexion :',
        ],
        'codeBox' => [
            'code' => $code,
            'caption' => 'Ce code expire dans 10 minutes. Ne le partagez avec personne.',
        ],
        'footerNote' => 'Si vous n’êtes pas à l’origine de cette connexion, changez immédiatement votre mot de passe ou contactez contact@wemantche.com.',
    ]);
    $res = wmSendEmail($pdo, [
        'to' => $targetEmail,
        'toName' => (string)($user['name'] ?? ''),
        'subject' => $code . ' — Code de connexion WEMANTCHE REDACTION',
        'template' => 'otp_login',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
    return ['otp' => $otpRow, 'mail' => $res, 'ttlSec' => 600];
}

function sendRegistrationOtpForUser(PDO $pdo, array $user, string $targetEmail): array {
    $code = (string)random_int(100000, 999999);
    $ttlMs = 10 * 60 * 1000;
    $otpRow = createOtpRow(
        $pdo,
        (string)$user['id'],
        $targetEmail,
        'register',
        hashOtpCode($code, (string)$user['id']),
        (int)round(microtime(true) * 1000) + $ttlMs
    );
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Code de confirmation d’inscription WEMANTCHE : ' . $code,
        'heading' => 'Confirmez votre inscription avec ce code OTP',
        'greeting' => 'Bonjour ' . (string)($user['name'] ?: 'cher utilisateur') . ',',
        'paragraphs' => [
            'Merci de créer votre compte sur WEMANTCHE REDACTION.',
            'Pour vérifier votre adresse email et activer votre espace client, saisissez le code à 6 chiffres ci-dessous :',
        ],
        'codeBox' => [
            'code' => $code,
            'caption' => 'Ce code expire dans 10 minutes. Ne le partagez avec personne.',
        ],
        'footerNote' => 'Si vous n’êtes pas à l’origine de cette inscription, vous pouvez ignorer cet email en toute sécurité.',
    ]);
    $res = wmSendEmail($pdo, [
        'to' => $targetEmail,
        'toName' => (string)($user['name'] ?? ''),
        'subject' => $code . ' — Confirmation d’inscription WEMANTCHE REDACTION',
        'template' => 'otp_register',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
    return ['otp' => $otpRow, 'mail' => $res, 'ttlSec' => 600];
}

function sendPasswordResetOtpForUser(PDO $pdo, array $user, string $email): array {
    $code = (string)random_int(100000, 999999);
    $ttlMs = 15 * 60 * 1000;
    createOtpRow(
        $pdo,
        (string)$user['id'],
        $email,
        'reset',
        hashOtpCode($code, (string)$user['id']),
        (int)round(microtime(true) * 1000) + $ttlMs
    );
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Code de réinitialisation de mot de passe : ' . $code,
        'heading' => 'Réinitialisation de votre mot de passe',
        'greeting' => 'Bonjour ' . (string)($user['name'] ?: 'cher utilisateur') . ',',
        'paragraphs' => [
            'Vous avez demandé à réinitialiser le mot de passe de votre compte WEMANTCHE REDACTION.',
            'Utilisez le code de sécurité ci-dessous pour définir votre nouveau mot de passe :',
        ],
        'codeBox' => [
            'code' => $code,
            'caption' => 'Valable 15 minutes.',
        ],
        'footerNote' => 'Si vous n’avez pas demandé cette réinitialisation, vous pouvez ignorer cet email en toute sécurité.',
    ]);
    return wmSendEmail($pdo, [
        'to' => $email,
        'toName' => (string)($user['name'] ?? ''),
        'subject' => $code . ' — Réinitialisation de mot de passe WEMANTCHE',
        'template' => 'otp_reset',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

function sendPasswordChangedConfirmation(PDO $pdo, array $user, string $email): array {
    $appUrl = resolveSafeOrigin();
    $rendered = wmRenderBrandedEmail([
        'preheader' => 'Confirmation de modification de votre mot de passe',
        'heading' => 'Votre mot de passe a été modifié',
        'greeting' => 'Bonjour ' . (string)($user['name'] ?: 'cher utilisateur') . ',',
        'paragraphs' => [
            'Nous vous confirmons que le mot de passe de votre compte WEMANTCHE REDACTION vient d’être mis à jour.',
            'Si vous n’êtes pas à l’origine de cette modification, contactez immédiatement notre support à contact@wemantche.com.',
        ],
        'ctaLabel' => 'Me connecter',
        'ctaUrl' => $appUrl . '/connexion',
    ]);
    return wmSendEmail($pdo, [
        'to' => $email,
        'toName' => (string)($user['name'] ?? ''),
        'subject' => 'Confirmation : mot de passe modifié — WEMANTCHE',
        'template' => 'password_changed',
        'html' => $rendered['html'],
        'text' => $rendered['text'],
    ]);
}

$action = trim((string)($_GET['__action'] ?? ''));
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $pdo = getPdo();
    wmEnsureAuthAndMailTables($pdo);

    if ($action === 'session' && $method === 'GET') {
        $auth = wmResolveAuthenticatedUser($pdo);
        if ($auth === null) {
            sendJson(200, ['authenticated' => false]);
        }
        sendJson(200, [
            'authenticated' => true,
            'user' => wmSanitizeUser($auth['user']),
            'token' => $auth['token'],
        ]);
    }

    if ($action === 'logout' && $method === 'POST') {
        wmClearAuthCookie();
        sendJson(200, ['ok' => true]);
    }

    if ($action === 'register' && $method === 'POST') {
        $body = readJsonBody();
        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $phone = trim((string)($body['phone'] ?? ''));
        $password = (string)($body['password'] ?? '');

        if ($name === '' || mb_strlen($name, 'UTF-8') < 2) {
            sendJson(400, ['error' => 'Renseignez votre nom complet.']);
        }
        if (!wmIsValidEmail($email)) {
            sendJson(400, ['error' => 'Adresse email invalide.']);
        }
        if (strlen($password) < 6) {
            sendJson(400, ['error' => 'Le mot de passe doit contenir au moins 6 caractères.']);
        }
        if (!wmIsSmtpConfigured()) {
            $smtpCfg = wmGetSmtpConfig();
            sendJson(503, [
                'error' => sprintf("L'envoi du code OTP d'inscription par email nécessite la configuration de SMTP_PASSWORD sur le serveur (%s).", $smtpCfg['host']),
                'smtpNotConfigured' => true,
            ]);
        }

        $existing = findUserByIdentifier($pdo, $email);
        if ($existing !== null && ($existing['status'] ?? '') !== 'en_attente_otp') {
            sendJson(409, ['error' => 'Un compte existe déjà avec cet email.']);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $hash = wmHashPassword($password);
        $safeName = mb_substr($name, 0, 120, 'UTF-8');
        $safePhone = mb_substr($phone, 0, 40, 'UTF-8');

        if ($existing !== null && ($existing['status'] ?? '') === 'en_attente_otp') {
            $id = (string)$existing['id'];
            $upd = $pdo->prepare('
                UPDATE "users"
                SET "name" = :name, "phone" = :phone, "password_hash" = :ph, "must_reset" = false, "updated_at" = :ua
                WHERE "id" = :id
            ');
            $upd->execute([
                ':name' => $safeName,
                ':phone' => $safePhone,
                ':ph' => $hash,
                ':ua' => $nowMs,
                ':id' => $id,
            ]);
            $userRow = array_merge($existing, ['name' => $safeName, 'phone' => $safePhone]);
        } else {
            $id = makeId('users');
            $ins = $pdo->prepare('
                INSERT INTO "users" (
                    "id", "name", "email", "phone", "password_hash", "role", "status",
                    "reset_code", "must_reset", "last_login_ts", "downloads_count", "created_at", "updated_at", "deleted"
                ) VALUES (
                    :id, :name, :email, :phone, :password_hash, \'client\', \'en_attente_otp\',
                    \'\', false, :last_login_ts, 0, :created_at, :updated_at, false
                )
            ');
            $ins->execute([
                ':id' => $id,
                ':name' => $safeName,
                ':email' => $email,
                ':phone' => $safePhone,
                ':password_hash' => $hash,
                ':last_login_ts' => $nowMs,
                ':created_at' => $nowMs,
                ':updated_at' => $nowMs,
            ]);
            $userRow = ['id' => $id, 'name' => $safeName, 'email' => $email, 'phone' => $safePhone];
        }

        $sent = sendRegistrationOtpForUser($pdo, $userRow, $email);
        if (empty($sent['mail']['sent'])) {
            $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true WHERE "id" = :id')->execute([':id' => $sent['otp']['id']]);
            $smtpCfg = wmGetSmtpConfig();
            sendJson(502, [
                'error' => $sent['mail']['error'] ?? sprintf("Impossible d'envoyer le code OTP d'inscription par email via %s.", $smtpCfg['host']),
            ]);
        }

        sendJson(201, [
            'otpRequired' => true,
            'purpose' => 'register',
            'challengeId' => $sent['otp']['id'],
            'maskedEmail' => wmMaskEmail($email),
            'expiresInSeconds' => $sent['ttlSec'],
        ]);
    }

    if ($action === 'login' && $method === 'POST') {
        $body = readJsonBody();
        $identifier = trim((string)($body['email'] ?? ''));
        $password = (string)($body['password'] ?? '');
        $requireAdmin = !empty($body['requireAdmin']);

        if ($identifier === '' || $password === '') {
            sendJson(400, ['error' => 'Renseignez votre identifiant et votre mot de passe.']);
        }

        $user = findUserByIdentifier($pdo, $identifier);
        if ($user === null) {
            sendJson(401, ['error' => 'Aucun compte trouvé avec cet identifiant.']);
        }
        if (($user['status'] ?? '') === 'en_attente_otp') {
            sendJson(403, ['error' => "Votre inscription n'est pas encore vérifiée par code OTP. Passez par l'onglet Inscription pour recevoir un nouveau code."]);
        }
        if (($user['status'] ?? '') === 'suspendu') {
            sendJson(403, ['error' => 'Ce compte est suspendu. Contactez le support.']);
        }
        if (($user['status'] ?? '') === 'désactivé') {
            sendJson(403, ['error' => 'Ce compte est désactivé. Contactez le support.']);
        }
        if ($requireAdmin && !in_array((string)($user['role'] ?? ''), wmStaffRoles(), true)) {
            sendJson(403, ['error' => "Ce compte n'a pas les droits d'accès à cet espace."]);
        }

        if (in_array((string)($user['role'] ?? ''), wmAdminRoles(), true) && empty($user['password_hash'])) {
            if (strlen($password) < 6) {
                sendJson(400, ['error' => 'Le mot de passe doit contenir au moins 6 caractères.']);
            }
            $upd = $pdo->prepare('UPDATE "users" SET "password_hash" = :ph, "updated_at" = :u WHERE "id" = :id');
            $upd->execute([
                ':ph' => wmHashPassword($password),
                ':u' => (int)round(microtime(true) * 1000),
                ':id' => (string)$user['id'],
            ]);
        } else {
            $check = wmVerifyPassword($password, (string)($user['password_hash'] ?? ''));
            if (!$check['ok']) {
                sendJson(401, ['error' => 'Mot de passe incorrect.']);
            }
            if ($check['needsUpgrade']) {
                try {
                    $upd = $pdo->prepare('UPDATE "users" SET "password_hash" = :ph, "updated_at" = :u WHERE "id" = :id');
                    $upd->execute([
                        ':ph' => wmHashPassword($password),
                        ':u' => (int)round(microtime(true) * 1000),
                        ':id' => (string)$user['id'],
                    ]);
                } catch (Throwable $ignored) {
                }
            }
        }

        $nowMs = (int)round(microtime(true) * 1000);
        try {
            $pdo->prepare('UPDATE "users" SET "last_login_ts" = :ts, "updated_at" = :u WHERE "id" = :id')
                ->execute([':ts' => $nowMs, ':u' => $nowMs, ':id' => $user['id']]);
        } catch (Throwable $ignored) {
        }
        $user['last_login_ts'] = $nowMs;
        $token = wmSignAuthToken($user);
        wmSetAuthCookie($token);

        sendJson(200, [
            'otpRequired' => false,
            'user' => wmSanitizeUser($user),
            'token' => $token,
        ]);
    }

    if ($action === 'verify-otp' && $method === 'POST') {
        $body = readJsonBody();
        $challengeId = trim((string)($body['challengeId'] ?? ''));
        $code = preg_replace('/\s+/', '', (string)($body['code'] ?? '')) ?? '';

        if ($challengeId === '' || !preg_match('/^\d{6}$/', $code)) {
            sendJson(400, ['error' => 'Saisissez le code de vérification à 6 chiffres.']);
        }

        $stmt = $pdo->prepare('SELECT * FROM "auth_otps" WHERE "id" = :id LIMIT 1');
        $stmt->execute([':id' => $challengeId]);
        $otp = $stmt->fetch();

        $otpPurpose = (string)($otp['purpose'] ?? '');
        if (!$otp || ($otpPurpose !== 'login' && $otpPurpose !== 'register')) {
            sendJson(400, ['error' => 'Session de vérification introuvable ou invalide.']);
        }
        if (!empty($otp['consumed']) && $otp['consumed'] !== 'f') {
            sendJson(400, ['error' => 'Ce code a déjà été utilisé. Demandez un nouveau code.']);
        }
        $nowMs = (int)round(microtime(true) * 1000);
        if ($nowMs > (int)($otp['expires_at'] ?? 0)) {
            $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true WHERE "id" = :id')->execute([':id' => $otp['id']]);
            sendJson(400, ['error' => 'Code expiré. Demandez un nouveau code OTP.']);
        }
        $attempts = (int)($otp['attempts'] ?? 0);
        if ($attempts >= 5) {
            $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true WHERE "id" = :id')->execute([':id' => $otp['id']]);
            sendJson(429, ['error' => 'Trop de tentatives erronées. Recommencez.']);
        }

        $matched = verifyOtpCodeHash($code, (string)$otp['user_id'], (string)$otp['code_hash']);
        if (!$matched) {
            $altStmt = $pdo->prepare('
                SELECT "id", "code_hash"
                FROM "auth_otps"
                WHERE "user_id" = :uid
                  AND "purpose" = :purpose
                  AND ("consumed" = false OR "consumed" IS NULL)
                  AND "expires_at" >= :now
                  AND ("deleted" = false OR "deleted" IS NULL)
                ORDER BY "created_at" DESC
                LIMIT 5
            ');
            $altStmt->execute([
                ':uid' => (string)$otp['user_id'],
                ':purpose' => $otpPurpose,
                ':now' => $nowMs,
            ]);
            foreach ($altStmt->fetchAll() as $altRow) {
                if (verifyOtpCodeHash($code, (string)$otp['user_id'], (string)($altRow['code_hash'] ?? ''))) {
                    $matched = true;
                    break;
                }
            }
        }

        if (!$matched) {
            $nextAttempts = $attempts + 1;
            $upd = $pdo->prepare('UPDATE "auth_otps" SET "attempts" = :a, "consumed" = :c, "updated_at" = :u WHERE "id" = :id');
            $upd->bindValue(':a', $nextAttempts, PDO::PARAM_INT);
            $upd->bindValue(':c', $nextAttempts >= 5, PDO::PARAM_BOOL);
            $upd->bindValue(':u', $nowMs, PDO::PARAM_INT);
            $upd->bindValue(':id', (string)$otp['id'], PDO::PARAM_STR);
            $upd->execute();

            if ($nextAttempts >= 5) {
                $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true, "updated_at" = :u WHERE "user_id" = :uid AND "purpose" = :purpose AND ("consumed" = false OR "consumed" IS NULL)')
                    ->execute([':u' => $nowMs, ':uid' => (string)$otp['user_id'], ':purpose' => $otpPurpose]);
            }

            $remaining = max(0, 5 - $nextAttempts);
            sendJson(401, [
                'error' => $remaining > 0
                    ? sprintf('Code OTP incorrect (%d tentative(s) restante(s)).', $remaining)
                    : 'Trop de tentatives erronées. Recommencez.',
            ]);
        }

        $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true, "updated_at" = :u WHERE "user_id" = :uid AND "purpose" = :purpose AND ("consumed" = false OR "consumed" IS NULL)')
            ->execute([':u' => $nowMs, ':uid' => (string)$otp['user_id'], ':purpose' => $otpPurpose]);

        $uStmt = $pdo->prepare('SELECT * FROM "users" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $uStmt->execute([':id' => $otp['user_id']]);
        $user = $uStmt->fetch();
        if (!$user) {
            sendJson(404, ['error' => 'Compte introuvable.']);
        }
        if (($user['status'] ?? '') === 'suspendu' || ($user['status'] ?? '') === 'désactivé') {
            sendJson(403, ['error' => 'Ce compte est bloqué. Contactez le support.']);
        }
        if ($otpPurpose === 'login' && ($user['status'] ?? '') === 'en_attente_otp') {
            sendJson(403, ['error' => 'Veuillez finaliser votre inscription avant de vous connecter.']);
        }

        $welcomeEmailSent = false;
        if ($otpPurpose === 'register') {
            $wasPending = ($user['status'] ?? '') === 'en_attente_otp';
            $pdo->prepare('UPDATE "users" SET "status" = \'actif\', "last_login_ts" = :ts, "updated_at" = :u WHERE "id" = :id')
                ->execute([':ts' => $nowMs, ':u' => $nowMs, ':id' => $user['id']]);
            $user['status'] = 'actif';
            $user['last_login_ts'] = $nowMs;

            if ($wasPending) {
                $safeName = (string)($user['name'] ?? '');
                $email = (string)($user['email'] ?? '');
                $safePhone = (string)($user['phone'] ?? '');
                try {
                    $nStmt = $pdo->prepare('
                        INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted")
                        VALUES (:id, \'admin@wemantche.com\', \'Nouvelle inscription\', :msg, \'/admin\', false, :ts, :c, :u, false)
                    ');
                    $nStmt->execute([
                        ':id' => makeId('notifications'),
                        ':msg' => $safeName . ' (' . $email . ') vient de confirmer son inscription par OTP.',
                        ':ts' => time(),
                        ':c' => $nowMs,
                        ':u' => $nowMs,
                    ]);
                } catch (Throwable $ignored) {
                }

                $appUrl = resolveSafeOrigin();
                $smtpSession = null;
                try {
                    $welcomeRendered = wmRenderBrandedEmail([
                        'preheader' => 'Bienvenue chez WEMANTCHE REDACTION — Votre compte est prêt',
                        'heading' => 'Bienvenue sur WEMANTCHE REDACTION !',
                        'greeting' => 'Bonjour ' . $safeName . ',',
                        'paragraphs' => [
                            'Votre compte client a bien été vérifié et activé. Vous pouvez dès maintenant accéder au catalogue de documents académiques et professionnels ou configurer une rédaction sur mesure.',
                            'Vous pouvez désormais vous connecter à tout moment avec votre adresse email et votre mot de passe.',
                        ],
                        'ctaLabel' => 'Accéder à mon espace client',
                        'ctaUrl' => $appUrl . '/espace-client',
                    ]);
                    $welcomeRes = wmSendEmailOnSession($pdo, $smtpSession, [
                        'to' => $email,
                        'toName' => $safeName,
                        'subject' => 'Bienvenue sur WEMANTCHE REDACTION !',
                        'template' => 'welcome',
                        'html' => $welcomeRendered['html'],
                        'text' => $welcomeRendered['text'],
                    ]);
                    $welcomeEmailSent = !empty($welcomeRes['sent']);

                    $smtpCfg = wmGetSmtpConfig();
                    $adminAlertEmail = getEnvStr('ADMIN_ALERT_EMAIL', $smtpCfg['user'] ?: 'contact@wemantche.com');
                    if (wmIsValidEmail($adminAlertEmail)) {
                        $adminRendered = wmRenderBrandedEmail([
                            'preheader' => 'Nouvelle inscription client : ' . $safeName,
                            'heading' => 'Nouvelle inscription sur la plateforme',
                            'paragraphs' => ['Un nouveau client vient de confirmer son inscription sur WEMANTCHE REDACTION.'],
                            'infoRows' => [
                                ['label' => 'Nom', 'value' => $safeName],
                                ['label' => 'Email', 'value' => $email],
                                ['label' => 'Téléphone / WhatsApp', 'value' => $safePhone ?: 'Non renseigné'],
                            ],
                            'ctaLabel' => 'Ouvrir l’administration',
                            'ctaUrl' => $appUrl . '/admin',
                        ]);
                        wmSendEmailOnSession($pdo, $smtpSession, [
                            'to' => $adminAlertEmail,
                            'toName' => 'Administration WEMANTCHE',
                            'subject' => 'Nouvelle inscription : ' . $safeName,
                            'template' => 'admin_notice',
                            'html' => $adminRendered['html'],
                            'text' => $adminRendered['text'],
                        ]);
                    }
                } finally {
                    wmCloseSmtpSession($smtpSession);
                }
            }
        } else {
            $pdo->prepare('UPDATE "users" SET "last_login_ts" = :ts, "updated_at" = :u WHERE "id" = :id')
                ->execute([':ts' => $nowMs, ':u' => $nowMs, ':id' => $user['id']]);
            $user['last_login_ts'] = $nowMs;
        }

        $token = wmSignAuthToken($user);
        wmSetAuthCookie($token);

        sendJson(200, [
            'user' => wmSanitizeUser($user),
            'token' => $token,
            'purpose' => $otpPurpose,
            'welcomeEmailSent' => $welcomeEmailSent,
        ]);
    }

    if ($action === 'resend-otp' && $method === 'POST') {
        $body = readJsonBody();
        $challengeId = trim((string)($body['challengeId'] ?? ''));
        if ($challengeId === '') {
            sendJson(400, ['error' => 'Référence de vérification manquante.']);
        }

        $stmt = $pdo->prepare('SELECT * FROM "auth_otps" WHERE "id" = :id LIMIT 1');
        $stmt->execute([':id' => $challengeId]);
        $prev = $stmt->fetch();
        $prevPurpose = (string)($prev['purpose'] ?? '');
        if (!$prev || ($prevPurpose !== 'login' && $prevPurpose !== 'register')) {
            sendJson(400, ['error' => 'Demande expirée. Recommencez.']);
        }
        $nowMs = (int)round(microtime(true) * 1000);
        if ($nowMs - (int)($prev['created_at'] ?? 0) < 45000) {
            sendJson(429, ['error' => 'Patientez 45 secondes avant de renvoyer un code (l’email précédent est peut-être encore en transit).']);
        }
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => 'Configuration SMTP serveur manquante.']);
        }

        $uStmt = $pdo->prepare('SELECT * FROM "users" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $uStmt->execute([':id' => $prev['user_id']]);
        $user = $uStmt->fetch();
        if (!$user || ($user['status'] ?? '') === 'suspendu' || ($user['status'] ?? '') === 'désactivé') {
            sendJson(403, ['error' => 'Compte indisponible.']);
        }

        $targetEmail = $prevPurpose === 'register'
            ? trim((string)($user['email'] ?? ''))
            : resolveOtpDeliveryEmail($user);
        if ($targetEmail === '') {
            sendJson(400, ['error' => 'Adresse email introuvable pour ce compte.']);
        }

        $sent = $prevPurpose === 'register'
            ? sendRegistrationOtpForUser($pdo, $user, $targetEmail)
            : sendLoginOtpForUser($pdo, $user, $targetEmail);
        if (empty($sent['mail']['sent'])) {
            $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true WHERE "id" = :id')->execute([':id' => $sent['otp']['id']]);
            sendJson(502, ['error' => 'Échec de renvoi du code OTP par email.']);
        }

        sendJson(200, [
            'challengeId' => $sent['otp']['id'],
            'purpose' => $prevPurpose,
            'maskedEmail' => wmMaskEmail($targetEmail),
            'expiresInSeconds' => $sent['ttlSec'],
        ]);
    }

    if ($action === 'change-password' && $method === 'POST') {
        $auth = wmResolveAuthenticatedUser($pdo);
        if ($auth === null) {
            sendJson(401, ['error' => 'Session expirée ou non authentifiée. Reconnectez-vous.']);
        }
        $user = $auth['user'];
        $body = readJsonBody();
        $currentPassword = (string)($body['currentPassword'] ?? '');
        $newPassword = (string)($body['newPassword'] ?? '');

        if (strlen($newPassword) < 6) {
            sendJson(400, ['error' => 'Le nouveau mot de passe doit contenir au moins 6 caractères.']);
        }
        if (!empty($user['password_hash'])) {
            $check = wmVerifyPassword($currentPassword, (string)$user['password_hash']);
            if (!$check['ok']) {
                sendJson(400, ['error' => 'Mot de passe actuel incorrect.']);
            }
            if ($currentPassword === $newPassword) {
                sendJson(400, ['error' => 'Choisissez un mot de passe différent de l’actuel.']);
            }
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $upd = $pdo->prepare('UPDATE "users" SET "password_hash" = :ph, "reset_code" = \'\', "must_reset" = false, "updated_at" = :u WHERE "id" = :id');
        $upd->execute([
            ':ph' => wmHashPassword($newPassword),
            ':u' => $nowMs,
            ':id' => $user['id'],
        ]);

        $email = trim((string)($user['email'] ?? ''));
        $emailSent = false;
        if (wmIsValidEmail($email)) {
            $res = sendPasswordChangedConfirmation($pdo, $user, $email);
            $emailSent = !empty($res['sent']);
        }

        sendJson(200, ['ok' => true, 'emailSent' => $emailSent]);
    }

    if ($action === 'forgot-password' && $method === 'POST') {
        $body = readJsonBody();
        $email = strtolower(trim((string)($body['email'] ?? '')));
        if (!wmIsValidEmail($email)) {
            sendJson(400, ['error' => 'Adresse email invalide.']);
        }
        if (!wmIsSmtpConfigured()) {
            sendJson(503, ['error' => "L'envoi du code de réinitialisation nécessite SMTP_PASSWORD dans la configuration serveur."]);
        }

        $user = findUserByIdentifier($pdo, $email);
        if ($user && ($user['status'] ?? '') !== 'suspendu' && ($user['status'] ?? '') !== 'désactivé' && ($user['status'] ?? '') !== 'en_attente_otp') {
            sendPasswordResetOtpForUser($pdo, $user, $email);
        }

        sendJson(200, [
            'ok' => true,
            'message' => "Si un compte actif correspond à cet email, un code de vérification à 6 chiffres vient d'être envoyé.",
        ]);
    }

    if ($action === 'reset-password' && $method === 'POST') {
        $body = readJsonBody();
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $code = preg_replace('/\s+/', '', (string)($body['code'] ?? '')) ?? '';
        $newPassword = (string)($body['newPassword'] ?? '');

        if (!wmIsValidEmail($email)) {
            sendJson(400, ['error' => 'Adresse email invalide.']);
        }
        if (!preg_match('/^\d{6}$/', $code)) {
            sendJson(400, ['error' => 'Saisissez le code à 6 chiffres reçu par email.']);
        }
        if (strlen($newPassword) < 6) {
            sendJson(400, ['error' => 'Le mot de passe doit contenir au moins 6 caractères.']);
        }

        $user = findUserByIdentifier($pdo, $email);
        if ($user === null) {
            sendJson(400, ['error' => 'Code de vérification invalide ou expiré.']);
        }

        $otpStmt = $pdo->prepare('
            SELECT * FROM "auth_otps"
            WHERE LOWER("email") = :email AND "purpose" = \'reset\' AND "consumed" = false AND ("deleted" = false OR "deleted" IS NULL)
            ORDER BY "created_at" DESC
            LIMIT 1
        ');
        $otpStmt->execute([':email' => $email]);
        $otp = $otpStmt->fetch();
        $nowMs = (int)round(microtime(true) * 1000);

        if (!$otp || $nowMs > (int)($otp['expires_at'] ?? 0)) {
            sendJson(400, ['error' => 'Code de vérification invalide ou expiré.']);
        }
        $attempts = (int)($otp['attempts'] ?? 0);
        if ($attempts >= 5) {
            $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true WHERE "id" = :id')->execute([':id' => $otp['id']]);
            sendJson(429, ['error' => 'Trop de tentatives. Demandez un nouveau code.']);
        }

        if (!verifyOtpCodeHash($code, (string)$user['id'], (string)$otp['code_hash'])) {
            $nextAttempts = $attempts + 1;
            $upd = $pdo->prepare('UPDATE "auth_otps" SET "attempts" = :a, "consumed" = :c, "updated_at" = :u WHERE "id" = :id');
            $upd->bindValue(':a', $nextAttempts, PDO::PARAM_INT);
            $upd->bindValue(':c', $nextAttempts >= 5, PDO::PARAM_BOOL);
            $upd->bindValue(':u', $nowMs, PDO::PARAM_INT);
            $upd->bindValue(':id', (string)$otp['id'], PDO::PARAM_STR);
            $upd->execute();
            sendJson(400, ['error' => 'Code de vérification incorrect.']);
        }

        $pdo->prepare('UPDATE "auth_otps" SET "consumed" = true, "updated_at" = :u WHERE "id" = :id')
            ->execute([':u' => $nowMs, ':id' => $otp['id']]);
        $pdo->prepare('UPDATE "users" SET "password_hash" = :ph, "reset_code" = \'\', "must_reset" = false, "updated_at" = :u WHERE "id" = :id')
            ->execute([':ph' => wmHashPassword($newPassword), ':u' => $nowMs, ':id' => $user['id']]);

        sendPasswordChangedConfirmation($pdo, $user, $email);
        sendJson(200, ['ok' => true]);
    }

    if ($action === 'admin-reset-user' && $method === 'POST') {
        $auth = wmResolveAuthenticatedUser($pdo);
        if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
            sendJson(403, ['error' => 'Accès réservé aux administrateurs.']);
        }

        $body = readJsonBody();
        $userId = trim((string)($body['userId'] ?? ''));
        $subAction = trim((string)($body['action'] ?? ''));

        $stmt = $pdo->prepare('SELECT * FROM "users" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $stmt->execute([':id' => $userId]);
        $targetUser = $stmt->fetch();
        if (!$targetUser) {
            sendJson(404, ['error' => 'Utilisateur introuvable.']);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        if ($subAction === 'set_password') {
            $newPassword = (string)($body['newPassword'] ?? '');
            if (strlen($newPassword) < 6) {
                sendJson(400, ['error' => 'Le mot de passe doit contenir au moins 6 caractères.']);
            }
            $pdo->prepare('UPDATE "users" SET "password_hash" = :ph, "reset_code" = \'\', "must_reset" = false, "updated_at" = :u WHERE "id" = :id')
                ->execute([':ph' => wmHashPassword($newPassword), ':u' => $nowMs, ':id' => $targetUser['id']]);
            $targetEmail = trim((string)($targetUser['email'] ?? ''));
            if (wmIsValidEmail($targetEmail)) {
                sendPasswordChangedConfirmation($pdo, $targetUser, $targetEmail);
            }
            sendJson(200, ['ok' => true]);
        }

        if ($subAction === 'send_reset_otp') {
            $targetEmail = strtolower(trim((string)($targetUser['email'] ?? '')));
            if (!wmIsValidEmail($targetEmail)) {
                sendJson(400, ['error' => 'Cet utilisateur ne possède pas une adresse email valide.']);
            }
            if (!wmIsSmtpConfigured()) {
                sendJson(503, ['error' => 'Configuration SMTP (SMTP_PASSWORD) manquante sur le serveur.']);
            }
            $res = sendPasswordResetOtpForUser($pdo, $targetUser, $targetEmail);
            if (empty($res['mail']['sent'])) {
                sendJson(502, ['error' => $res['mail']['error'] ?? 'Échec d’envoi par email.']);
            }
            sendJson(200, ['ok' => true, 'emailedTo' => wmMaskEmail($targetEmail)]);
        }

        sendJson(400, ['error' => 'Action invalide.']);
    }

    if ($action === 'admin-manage-writer' && $method === 'POST') {
        $auth = wmResolveAuthenticatedUser($pdo);
        if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
            sendJson(403, ['error' => 'Accès réservé aux administrateurs.']);
        }

        $body = readJsonBody();
        $subAction = trim((string)($body['action'] ?? ''));
        $nowMs = (int)round(microtime(true) * 1000);

        if ($subAction === 'create_writer') {
            $name = trim((string)($body['name'] ?? ''));
            $email = strtolower(trim((string)($body['email'] ?? '')));
            $phone = trim((string)($body['phone'] ?? ''));
            $password = (string)($body['password'] ?? '');
            $sendWelcome = !isset($body['sendWelcomeEmail']) || !empty($body['sendWelcomeEmail']);

            if ($name === '' || strlen($name) < 2) {
                sendJson(400, ['error' => 'Renseignez le nom complet du rédacteur.']);
            }
            if (!wmIsValidEmail($email)) {
                sendJson(400, ['error' => 'Adresse email invalide.']);
            }
            if (strlen($password) < 6) {
                sendJson(400, ['error' => 'Le mot de passe doit contenir au moins 6 caractères.']);
            }

            $existing = findUserByIdentifier($pdo, $email);
            if ($existing !== null) {
                sendJson(409, ['error' => 'Un compte existe déjà avec cet email. Utilisez la promotion sur le compte existant.']);
            }

            $newId = makeId('users');
            $safeName = function_exists('mb_substr') ? mb_substr($name, 0, 120, 'UTF-8') : substr($name, 0, 120);
            $safePhone = function_exists('mb_substr') ? mb_substr($phone, 0, 40, 'UTF-8') : substr($phone, 0, 40);
            $stmt = $pdo->prepare('
                INSERT INTO "users" (
                    "id", "name", "email", "phone", "password_hash", "role", "status",
                    "reset_code", "must_reset", "downloads_count", "created_at", "updated_at", "deleted"
                ) VALUES (
                    :id, :name, :email, :phone, :ph, \'redacteur\', \'actif\',
                    \'\', false, 0, :ca, :ua, false
                ) RETURNING *
            ');
            $stmt->execute([
                ':id' => $newId,
                ':name' => $safeName,
                ':email' => $email,
                ':phone' => $safePhone,
                ':ph' => wmHashPassword($password),
                ':ca' => $nowMs,
                ':ua' => $nowMs,
            ]);
            $created = $stmt->fetch() ?: ['id' => $newId, 'name' => $safeName, 'email' => $email, 'phone' => $safePhone, 'role' => 'redacteur', 'status' => 'actif'];

            try {
                $pdo->prepare('
                    INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
                    VALUES (:id, :ae, :act, :tgt, :det, :ts, :ca, :ua, false)
                ')->execute([
                    ':id' => makeId('admin_logs'),
                    ':ae' => (string)($auth['user']['email'] ?? 'admin'),
                    ':act' => 'Création compte rédacteur',
                    ':tgt' => $newId,
                    ':det' => $safeName . ' (' . $email . ')',
                    ':ts' => $nowMs,
                    ':ca' => $nowMs,
                    ':ua' => $nowMs,
                ]);
            } catch (Throwable $ignored) {
            }

            $emailSent = false;
            if ($sendWelcome && wmIsSmtpConfigured()) {
                $mRes = wmSendWriterAccountCreatedEmail($pdo, $email, $safeName);
                $emailSent = !empty($mRes['sent']);
            }

            sendJson(201, [
                'ok' => true,
                'user' => wmSanitizeUser($created),
                'emailSent' => $emailSent,
            ]);
        }

        if ($subAction === 'set_role') {
            $userId = trim((string)($body['userId'] ?? ''));
            $role = trim((string)($body['role'] ?? ''));
            $hasStatus = array_key_exists('status', $body) && $body['status'] !== null;
            $status = $hasStatus ? trim((string)$body['status']) : '';

            if ($userId === '') {
                sendJson(400, ['error' => 'Identifiant utilisateur requis.']);
            }
            if ($userId === (string)$auth['user']['id']) {
                sendJson(400, ['error' => 'Vous ne pouvez pas modifier votre propre rôle.']);
            }
            if ($role !== 'redacteur' && $role !== 'client') {
                sendJson(400, ['error' => 'Rôle invalide (redacteur ou client attendu).']);
            }
            if ($hasStatus && !in_array($status, ['actif', 'suspendu', 'désactivé'], true)) {
                sendJson(400, ['error' => 'Statut utilisateur invalide.']);
            }

            $stmt = $pdo->prepare('SELECT * FROM "users" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $stmt->execute([':id' => $userId]);
            $targetUser = $stmt->fetch();
            if (!$targetUser) {
                sendJson(404, ['error' => 'Utilisateur introuvable.']);
            }
            if (in_array((string)($targetUser['role'] ?? ''), wmAdminRoles(), true)) {
                sendJson(403, ['error' => 'Impossible de rétrograder un administrateur via la gestion des rédacteurs.']);
            }

            if ($hasStatus) {
                $pdo->prepare('UPDATE "users" SET "role" = :r, "status" = :s, "updated_at" = :u WHERE "id" = :id')
                    ->execute([':r' => $role, ':s' => $status, ':u' => $nowMs, ':id' => $userId]);
                $targetUser['status'] = $status;
            } else {
                $pdo->prepare('UPDATE "users" SET "role" = :r, "updated_at" = :u WHERE "id" = :id')
                    ->execute([':r' => $role, ':u' => $nowMs, ':id' => $userId]);
            }
            $targetUser['role'] = $role;
            $targetUser['updated_at'] = $nowMs;

            try {
                $pdo->prepare('
                    INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
                    VALUES (:id, :ae, :act, :tgt, :det, :ts, :ca, :ua, false)
                ')->execute([
                    ':id' => makeId('admin_logs'),
                    ':ae' => (string)($auth['user']['email'] ?? 'admin'),
                    ':act' => 'Changement rôle rédacteur',
                    ':tgt' => $userId,
                    ':det' => ($targetUser['email'] ?? $targetUser['name'] ?? $userId) . ' -> ' . $role . ($hasStatus ? ' (' . $status . ')' : ''),
                    ':ts' => $nowMs,
                    ':ca' => $nowMs,
                    ':ua' => $nowMs,
                ]);
            } catch (Throwable $ignored) {
            }

            sendJson(200, ['ok' => true, 'user' => wmSanitizeUser($targetUser)]);
        }

        sendJson(400, ['error' => 'Action invalide.']);
    }

    sendJson(404, ['error' => 'Endpoint auth introuvable.']);
} catch (Throwable $e) {
    error_log('[auth.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur lors de l’authentification.']);
}
