<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/mailer_lib.php';

function wmWriterReadJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function wmWriterDecodeJsonField($val, $fallback) {
    if (is_array($val)) {
        return $val;
    }
    if (is_string($val) && $val !== '') {
        $decoded = json_decode($val, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return $fallback;
}

function wmNormalizeWriterRow(array $row, string $kind): array {
    foreach (['created_at', 'updated_at', 'uploaded_at', 'created_ts', 'pages', 'estimated_price', 'max_downloads', 'subtotal', 'discount', 'tax', 'total', 'version', 'downloads_used', 'file_size'] as $numCol) {
        if (array_key_exists($numCol, $row) && $row[$numCol] !== null && $row[$numCol] !== '') {
            $row[$numCol] = (int)$row[$numCol];
        }
    }
    foreach (['deleted', 'indicative_quote', 'is_current', 'read'] as $boolCol) {
        if (array_key_exists($boolCol, $row)) {
            $v = $row[$boolCol];
            $row[$boolCol] = ($v === true || $v === 't' || $v === 'true' || $v === 1 || $v === '1');
        }
    }
    if ($kind === 'custom') {
        $row['options'] = wmWriterDecodeJsonField($row['options'] ?? [], []);
        $row['answers'] = wmWriterDecodeJsonField($row['answers'] ?? [], []);
        $row['sections_snapshot'] = wmWriterDecodeJsonField($row['sections_snapshot'] ?? [], []);
        $row['applied_rules'] = wmWriterDecodeJsonField($row['applied_rules'] ?? [], []);
        $row['status_history'] = wmWriterDecodeJsonField($row['status_history'] ?? [], []);
    } elseif ($kind === 'catalog') {
        $row['items'] = wmWriterDecodeJsonField($row['items'] ?? [], []);
    }
    return $row;
}

function wmIsOrderAssignedToUser(?array $order, array $user): bool {
    if (!$order) {
        return false;
    }
    $del = $order['deleted'] ?? false;
    if ($del === true || $del === 't' || $del === 'true' || $del === 1 || $del === '1') {
        return false;
    }
    $userId = trim((string)($user['id'] ?? ''));
    $assignedWriterId = trim((string)($order['assigned_writer_id'] ?? ''));
    if ($assignedWriterId !== '') {
        return $assignedWriterId === $userId;
    }
    $assignedTo = strtolower(trim((string)($order['assigned_to'] ?? '')));
    if ($assignedTo === '') {
        return false;
    }
    $userEmail = strtolower(trim((string)($user['email'] ?? '')));
    $userName = strtolower(trim((string)($user['name'] ?? '')));
    return ($userEmail !== '' && $assignedTo === $userEmail) || ($userName !== '' && $assignedTo === $userName);
}

$NEUTRAL_CLIENT_STATUS_LABELS = [
    'reçue' => 'Commande reçue',
    'paiement confirmé' => 'Paiement confirmé',
    'en analyse' => 'En cours d’analyse',
    'attribuée' => 'Prise en charge',
    'en rédaction' => 'Rédaction en cours',
    'en révision' => 'Contrôle qualité',
    'livrée' => 'Livrée',
    'terminée' => 'Terminée',
    'annulée' => 'Annulée',
];

$route = trim((string)($_GET['__route'] ?? ''), '/');
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $pdo = getPdo();
    $auth = wmResolveAuthenticatedUser($pdo);
    if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmStaffRoles(), true)) {
        sendJson(403, ['error' => 'Accès réservé aux rédacteurs.']);
    }
    $user = $auth['user'];
    $isWriterOnly = in_array((string)($user['role'] ?? ''), wmWriterRoles(), true);

    if ($route === 'orders' && $method === 'GET') {
        $writerEmail = strtolower(trim((string)($user['email'] ?? '')));

        $customRows = $pdo->query('SELECT * FROM "custom_orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $catalogRows = $pdo->query('SELECT * FROM "orders" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();

        $customOrders = [];
        $assignedIds = [];
        foreach ($customRows as $r) {
            $norm = wmNormalizeWriterRow($r, 'custom');
            if (wmIsOrderAssignedToUser($norm, $user)) {
                $customOrders[] = $norm;
                $assignedIds[(string)$norm['id']] = true;
            }
        }
        usort($customOrders, static fn(array $a, array $b): int => (int)($b['created_at'] ?? 0) <=> (int)($a['created_at'] ?? 0));

        $orders = [];
        foreach ($catalogRows as $r) {
            $norm = wmNormalizeWriterRow($r, 'catalog');
            if (wmIsOrderAssignedToUser($norm, $user)) {
                $orders[] = $norm;
                $assignedIds[(string)$norm['id']] = true;
            }
        }
        usort($orders, static fn(array $a, array $b): int => (int)($b['created_at'] ?? 0) <=> (int)($a['created_at'] ?? 0));

        $fileRows = $pdo->query('SELECT * FROM "order_files" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $orderFiles = [];
        foreach ($fileRows as $f) {
            if (!isset($assignedIds[(string)($f['order_id'] ?? '')])) {
                continue;
            }
            $normF = wmNormalizeWriterRow($f, 'file');
            $fd = (string)($normF['file_data'] ?? '');
            if ($fd !== '' && strpos($fd, '/') !== 0 && stripos($fd, 'http') !== 0) {
                $normF['file_data'] = '';
            }
            $orderFiles[] = $normF;
        }
        usort($orderFiles, static fn(array $a, array $b): int => (int)($b['uploaded_at'] ?? 0) <=> (int)($a['uploaded_at'] ?? 0));

        $logRows = $pdo->query('SELECT * FROM "admin_logs" WHERE ("deleted" = false OR "deleted" IS NULL) LIMIT 2000')->fetchAll();
        $notes = [];
        foreach ($logRows as $l) {
            $act = (string)($l['action'] ?? '');
            if (($act === 'Note interne sur mesure' || $act === 'Note interne rédaction') && isset($assignedIds[(string)($l['target'] ?? '')])) {
                $notes[] = wmNormalizeWriterRow($l, 'log');
            }
        }
        usort($notes, static fn(array $a, array $b): int => (int)($b['created_ts'] ?? 0) <=> (int)($a['created_ts'] ?? 0));

        $notifications = [];
        if ($writerEmail !== '') {
            $nStmt = $pdo->prepare('SELECT * FROM "notifications" WHERE LOWER("user_email") = :email AND ("deleted" = false OR "deleted" IS NULL) LIMIT 200');
            $nStmt->execute([':email' => $writerEmail]);
            foreach ($nStmt->fetchAll() as $n) {
                $notifications[] = wmNormalizeWriterRow($n, 'notif');
            }
            usort($notifications, static fn(array $a, array $b): int => (int)($b['created_ts'] ?? 0) <=> (int)($a['created_ts'] ?? 0));
        }

        $maxDl = 3;
        try {
            $sStmt = $pdo->query('SELECT "value" FROM "settings" WHERE "key" = \'max_downloads\' AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $sRow = $sStmt ? $sStmt->fetch() : null;
            if ($sRow && (int)$sRow['value'] > 0) {
                $maxDl = (int)$sRow['value'];
            }
        } catch (Throwable $ignored) {
        }

        sendJson(200, [
            'customOrders' => $customOrders,
            'orders' => $orders,
            'orderFiles' => $orderFiles,
            'notes' => $notes,
            'notifications' => $notifications,
            'maxDownloads' => $maxDl,
        ]);
    }

    if (preg_match('#^files/([^/]+)$#', $route, $m) && $method === 'GET') {
        $fileId = urldecode($m[1]);
        $stmt = $pdo->prepare('SELECT * FROM "order_files" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $stmt->execute([':id' => $fileId]);
        $file = $stmt->fetch();
        if (!$file) {
            sendJson(404, ['error' => 'Fichier introuvable.']);
        }
        if ($isWriterOnly) {
            $orderId = (string)($file['order_id'] ?? '');
            $cStmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $cStmt->execute([':id' => $orderId]);
            $orderRow = $cStmt->fetch();
            if (!$orderRow) {
                $oStmt = $pdo->prepare('SELECT * FROM "orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $oStmt->execute([':id' => $orderId]);
                $orderRow = $oStmt->fetch();
            }
            if (!wmIsOrderAssignedToUser($orderRow ?: null, $user)) {
                sendJson(403, ['error' => 'Ce fichier n’appartient pas à une commande qui vous est attribuée.']);
            }
        }
        sendJson(200, wmNormalizeWriterRow($file, 'file'));
    }

    if (preg_match('#^custom-orders/([^/]+)/status$#', $route, $m) && $method === 'POST') {
        $orderId = urldecode($m[1]);
        $body = wmWriterReadJsonBody();
        $status = trim((string)($body['status'] ?? ''));
        $note = trim((string)($body['note'] ?? ''));
        $notifyClient = !isset($body['notifyClient']) || !empty($body['notifyClient']);

        $allowedStatuses = ['attribuée', 'en rédaction', 'en révision', 'livrée', 'terminée'];
        if (!in_array($status, $allowedStatuses, true)) {
            sendJson(400, ['error' => 'Statut rédactionnel non autorisé.']);
        }

        $cStmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $cStmt->execute([':id' => $orderId]);
        $order = $cStmt->fetch();
        if (!$order) {
            sendJson(404, ['error' => 'Commande introuvable.']);
        }
        if ($isWriterOnly && !wmIsOrderAssignedToUser($order, $user)) {
            sendJson(403, ['error' => 'Cette commande ne vous est pas attribuée.']);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $history = wmWriterDecodeJsonField($order['status_history'] ?? [], []);
        $entry = [
            'status' => $status,
            'at' => $nowMs,
            'by' => (string)($user['email'] ?? $user['name'] ?? 'redacteur'),
        ];
        if ($note !== '') {
            $entry['note'] = $note;
        }
        $history[] = $entry;
        $historyJson = (string)json_encode($history, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $upd = $pdo->prepare('UPDATE "custom_orders" SET "status" = :st, "status_history" = CAST(:hist AS jsonb), "updated_at" = :u WHERE "id" = :id RETURNING *');
        $upd->execute([':st' => $status, ':hist' => $historyJson, ':u' => $nowMs, ':id' => $orderId]);
        $updatedOrder = $upd->fetch() ?: $order;

        try {
            $pdo->prepare('
                INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
                VALUES (:id, :ae, :act, :tgt, :det, :ts, :ca, :ua, false)
            ')->execute([
                ':id' => makeId('admin_logs'),
                ':ae' => (string)($user['email'] ?? $user['name'] ?? 'redacteur'),
                ':act' => 'Statut rédaction sur mesure',
                ':tgt' => $orderId,
                ':det' => (string)($order['order_number'] ?? $orderId) . ' -> ' . $status,
                ':ts' => $nowMs,
                ':ca' => $nowMs,
                ':ua' => $nowMs,
            ]);
        } catch (Throwable $ignored) {
        }

        $clientEmail = strtolower(trim((string)($order['customer_email'] ?? '')));
        if ($notifyClient && $clientEmail !== '') {
            $neutralLabel = $NEUTRAL_CLIENT_STATUS_LABELS[$status] ?? $status;
            try {
                $pdo->prepare('
                    INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted")
                    VALUES (:id, :ue, :t, :m, \'/espace-client\', false, :ts, :ca, :ua, false)
                ')->execute([
                    ':id' => makeId('notifications'),
                    ':ue' => $clientEmail,
                    ':t' => 'Mise à jour commande ' . (string)($order['order_number'] ?? ''),
                    ':m' => 'Votre demande sur mesure est maintenant : ' . $neutralLabel . '.',
                    ':ts' => $nowMs,
                    ':ca' => $nowMs,
                    ':ua' => $nowMs,
                ]);
            } catch (Throwable $ignored) {
            }

            if (wmIsSmtpConfigured() && wmIsValidEmail($clientEmail)) {
                $appUrl = resolveSafeOrigin();
                $orderNum = (string)($order['order_number'] ?? '');
                $rendered = wmRenderBrandedEmail([
                    'preheader' => 'Mise à jour de votre commande ' . $orderNum,
                    'heading' => 'Mise à jour commande ' . $orderNum,
                    'greeting' => 'Bonjour ' . (string)($order['customer_name'] ?? 'Client') . ',',
                    'paragraphs' => ['Le statut de votre commande sur mesure ' . $orderNum . ' est désormais : ' . $neutralLabel . '.'],
                    'infoRows' => [
                        ['label' => 'Commande', 'value' => $orderNum ?: '—'],
                        ['label' => 'Nouveau statut', 'value' => $neutralLabel],
                    ],
                    'ctaLabel' => 'Suivre dans mon espace client',
                    'ctaUrl' => $appUrl . '/espace-client',
                ]);
                wmSendEmail($pdo, [
                    'to' => $clientEmail,
                    'toName' => (string)($order['customer_name'] ?? ''),
                    'subject' => 'Commande ' . $orderNum . ' — ' . $neutralLabel,
                    'template' => 'custom_status',
                    'html' => $rendered['html'],
                    'text' => $rendered['text'],
                ]);
            }
        }

        sendJson(200, ['ok' => true, 'order' => wmNormalizeWriterRow($updatedOrder, 'custom')]);
    }

    if (preg_match('#^orders/([^/]+)/note$#', $route, $m) && $method === 'POST') {
        $orderId = urldecode($m[1]);
        $body = wmWriterReadJsonBody();
        $orderKind = ((string)($body['orderKind'] ?? 'custom') === 'catalog') ? 'catalog' : 'custom';
        $note = trim((string)($body['note'] ?? ''));

        if ($note === '') {
            sendJson(400, ['error' => 'Saisissez une note interne avant d’enregistrer.']);
        }

        $table = $orderKind === 'catalog' ? 'orders' : 'custom_orders';
        $stmt = $pdo->prepare('SELECT * FROM "' . $table . '" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            sendJson(404, ['error' => 'Commande introuvable.']);
        }
        if ($isWriterOnly && !wmIsOrderAssignedToUser($order, $user)) {
            sendJson(403, ['error' => 'Cette commande ne vous est pas attribuée.']);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $logId = makeId('admin_logs');
        $action = $orderKind === 'catalog' ? 'Note interne rédaction' : 'Note interne sur mesure';
        $safeNote = function_exists('mb_substr') ? mb_substr($note, 0, 1500, 'UTF-8') : substr($note, 0, 1500);
        $adminEmail = (string)($user['email'] ?? $user['name'] ?? 'redacteur');

        $ins = $pdo->prepare('
            INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
            VALUES (:id, :ae, :act, :tgt, :det, :ts, :ca, :ua, false)
            RETURNING *
        ');
        $ins->execute([
            ':id' => $logId,
            ':ae' => $adminEmail,
            ':act' => $action,
            ':tgt' => $orderId,
            ':det' => $safeNote,
            ':ts' => $nowMs,
            ':ca' => $nowMs,
            ':ua' => $nowMs,
        ]);
        $created = $ins->fetch() ?: [
            'id' => $logId,
            'admin_email' => $adminEmail,
            'action' => $action,
            'target' => $orderId,
            'details' => $safeNote,
            'created_ts' => $nowMs,
        ];
        sendJson(201, ['ok' => true, 'note' => wmNormalizeWriterRow($created, 'log')]);
    }

    if ($route === 'deliver' && $method === 'POST') {
        $body = wmWriterReadJsonBody();
        $orderId = trim((string)($body['orderId'] ?? ''));
        $orderKind = ((string)($body['orderKind'] ?? 'custom') === 'catalog') ? 'catalog' : 'custom';
        $fileName = trim((string)($body['fileName'] ?? ''));
        $fileExt = strtolower(trim((string)($body['fileExt'] ?? '')));
        $fileSize = max(0, (int)($body['fileSize'] ?? 0));
        $fileData = trim((string)($body['fileData'] ?? ''));
        $replaceFileId = trim((string)($body['replaceFileId'] ?? ''));

        if ($orderId === '' || $fileName === '' || $fileData === '') {
            sendJson(400, ['error' => 'Paramètres de livraison incomplets.']);
        }

        $table = $orderKind === 'catalog' ? 'orders' : 'custom_orders';
        $stmt = $pdo->prepare('SELECT * FROM "' . $table . '" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            sendJson(404, ['error' => 'Commande introuvable.']);
        }
        if ($isWriterOnly && !wmIsOrderAssignedToUser($order, $user)) {
            sendJson(403, ['error' => 'Cette commande ne vous est pas attribuée.']);
        }

        $fStmt = $pdo->prepare('SELECT * FROM "order_files" WHERE "order_id" = :oid AND ("deleted" = false OR "deleted" IS NULL)');
        $fStmt->execute([':oid' => $orderId]);
        $existingFiles = $fStmt->fetchAll();

        $nextVersion = 1;
        $toDeactivate = [];
        foreach ($existingFiles as $ef) {
            $curr = ($ef['is_current'] === true || $ef['is_current'] === 't' || $ef['is_current'] === 1 || $ef['is_current'] === '1');
            if ((string)($ef['order_kind'] ?? '') === $orderKind && $curr && (($replaceFileId !== '' && (string)$ef['id'] === $replaceFileId) || (string)$ef['file_name'] === $fileName)) {
                $nextVersion = max($nextVersion, ((int)($ef['version'] ?? 1)) + 1);
                $toDeactivate[] = (string)$ef['id'];
            }
        }
        foreach ($toDeactivate as $prevId) {
            $pdo->prepare('UPDATE "order_files" SET "is_current" = false WHERE "id" = :id')->execute([':id' => $prevId]);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $fileId = makeId('order_files');
        $safeName = function_exists('mb_substr') ? mb_substr($fileName, 0, 220, 'UTF-8') : substr($fileName, 0, 220);
        $safeExt = substr($fileExt, 0, 20);
        $uploader = (string)($user['email'] ?? $user['name'] ?? 'redacteur');

        $ins = $pdo->prepare('
            INSERT INTO "order_files" (
                "id", "order_id", "order_kind", "file_name", "file_ext", "file_size", "file_data",
                "version", "is_current", "downloads_used", "uploaded_by", "uploaded_at", "created_at", "updated_at", "deleted"
            ) VALUES (
                :id, :oid, :ok, :fn, :fe, :fs, :fd,
                :ver, true, 0, :ub, :ua, :ca, :upa, false
            ) RETURNING *
        ');
        $ins->execute([
            ':id' => $fileId,
            ':oid' => $orderId,
            ':ok' => $orderKind,
            ':fn' => $safeName,
            ':fe' => $safeExt,
            ':fs' => $fileSize,
            ':fd' => $fileData,
            ':ver' => $nextVersion,
            ':ub' => $uploader,
            ':ua' => $nowMs,
            ':ca' => $nowMs,
            ':upa' => $nowMs,
        ]);
        $createdFile = $ins->fetch() ?: ['id' => $fileId, 'order_id' => $orderId, 'order_kind' => $orderKind, 'file_name' => $safeName, 'file_ext' => $safeExt, 'file_size' => $fileSize, 'version' => $nextVersion, 'is_current' => true, 'downloads_used' => 0, 'uploaded_at' => $nowMs];

        $updatedOrder = $order;
        if ($orderKind === 'custom' && (string)($order['status'] ?? '') !== 'terminée') {
            $history = wmWriterDecodeJsonField($order['status_history'] ?? [], []);
            $history[] = [
                'status' => 'terminée',
                'at' => $nowMs,
                'by' => $uploader,
                'note' => 'Livrable déposé (' . $safeName . ')',
            ];
            $hJson = (string)json_encode($history, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $oUpd = $pdo->prepare('UPDATE "custom_orders" SET "status" = \'terminée\', "status_history" = CAST(:hist AS jsonb), "updated_at" = :u WHERE "id" = :id RETURNING *');
            $oUpd->execute([':hist' => $hJson, ':u' => $nowMs, ':id' => $orderId]);
            $updatedOrder = $oUpd->fetch() ?: $order;
        }

        try {
            $pdo->prepare('
                INSERT INTO "admin_logs" ("id", "admin_email", "action", "target", "details", "created_ts", "created_at", "updated_at", "deleted")
                VALUES (:id, :ae, \'Livraison rédacteur\', :tgt, :det, :ts, :ca, :ua, false)
            ')->execute([
                ':id' => makeId('admin_logs'),
                ':ae' => $uploader,
                ':tgt' => $orderId,
                ':det' => (string)($order['order_number'] ?? $orderId) . ' — ' . $safeName . ' (v' . $nextVersion . ')',
                ':ts' => $nowMs,
                ':ca' => $nowMs,
                ':ua' => $nowMs,
            ]);
        } catch (Throwable $ignored) {
        }

        $clientEmail = strtolower(trim((string)($order['customer_email'] ?? '')));
        if ($clientEmail !== '') {
            try {
                $pdo->prepare('
                    INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted")
                    VALUES (:id, :ue, \'Votre document est prêt !\', :m, \'/espace-client\', false, :ts, :ca, :ua, false)
                ')->execute([
                    ':id' => makeId('notifications'),
                    ':ue' => $clientEmail,
                    ':m' => 'Le fichier « ' . $safeName . ' » pour la commande ' . (string)($order['order_number'] ?? '') . ' est disponible dans votre espace client.',
                    ':ts' => $nowMs,
                    ':ca' => $nowMs,
                    ':ua' => $nowMs,
                ]);
            } catch (Throwable $ignored) {
            }

            if (wmIsSmtpConfigured() && wmIsValidEmail($clientEmail)) {
                $appUrl = resolveSafeOrigin();
                $orderNum = (string)($order['order_number'] ?? '');
                $docLabel = $orderKind === 'catalog' ? 'Commande catalogue' : (string)($order['doc_type'] ?? 'Document sur mesure');
                $rendered = wmRenderBrandedEmail([
                    'preheader' => 'Votre document ' . $orderNum . ' est prêt',
                    'heading' => 'Votre document final est disponible !',
                    'greeting' => 'Bonjour ' . (string)($order['customer_name'] ?? 'Client') . ',',
                    'paragraphs' => [
                        'Bonne nouvelle : la rédaction de votre commande ' . $orderNum . ' (' . $docLabel . ') est terminée.',
                        'Connectez-vous à votre espace client pour télécharger votre fichier livré.',
                    ],
                    'infoRows' => [
                        ['label' => 'Commande', 'value' => $orderNum ?: '—'],
                        ['label' => 'Document', 'value' => $docLabel ?: 'Sur mesure'],
                        ['label' => 'Fichier livré', 'value' => $safeName],
                    ],
                    'ctaLabel' => 'Télécharger mon document',
                    'ctaUrl' => $appUrl . '/espace-client',
                ]);
                wmSendEmail($pdo, [
                    'to' => $clientEmail,
                    'toName' => (string)($order['customer_name'] ?? ''),
                    'subject' => 'Votre document est prêt — ' . ($orderNum ?: 'WEMANTCHE'),
                    'template' => 'delivery_ready',
                    'html' => $rendered['html'],
                    'text' => $rendered['text'],
                ]);
            }
        }

        sendJson(201, [
            'ok' => true,
            'file' => wmNormalizeWriterRow($createdFile, 'file'),
            'order' => wmNormalizeWriterRow($updatedOrder, $orderKind),
        ]);
    }

    sendJson(404, ['error' => 'Endpoint rédaction introuvable.']);
} catch (Throwable $e) {
    error_log('[writer.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur lors de la gestion rédactionnelle.']);
}
