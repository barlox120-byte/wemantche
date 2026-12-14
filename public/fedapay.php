<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

function loadEnvFiles(): void {
    $candidates = [
        __DIR__ . '/.env',
        dirname(__DIR__) . '/.env',
    ];
    foreach ($candidates as $file) {
        if (!is_file($file) || !is_readable($file)) {
            continue;
        }
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || strpos($trimmed, '#') === 0) {
                continue;
            }
            $eqPos = strpos($trimmed, '=');
            if ($eqPos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $eqPos));
            $val = trim(substr($trimmed, $eqPos + 1));
            $len = strlen($val);
            if ($len >= 2 && (($val[0] === '"' && $val[$len - 1] === '"') || ($val[0] === "'" && $val[$len - 1] === "'"))) {
                $val = substr($val, 1, -1);
            }
            if ($key !== '' && getenv($key) === false) {
                putenv($key . '=' . $val);
                $_ENV[$key] = $val;
            }
        }
        break;
    }
}

loadEnvFiles();

function sendJson(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getEnvStr(string $key, string $default = ''): string {
    $v = getenv($key);
    if ($v === false) {
        return $default;
    }
    return trim((string)$v);
}

function getFedaPaySecretKey(): string {
    return getEnvStr('FEDAPAY_SECRET_KEY');
}

function getFedaPayWebhookSecret(): string {
    return getEnvStr('FEDAPAY_WEBHOOK_SECRET');
}

function resolveFedaPayMode(string $secretKey): string {
    $envMode = strtolower(getEnvStr('FEDAPAY_ENV'));
    if ($envMode === 'live' || $envMode === 'production') {
        return 'live';
    }
    if ($envMode === 'sandbox' || $envMode === 'test') {
        return 'sandbox';
    }
    if (strpos($secretKey, 'sk_live_') === 0) {
        return 'live';
    }
    return 'sandbox';
}

function getFedaPayApiBase(string $mode): string {
    return $mode === 'live' ? 'https://api.fedapay.com/v1' : 'https://sandbox-api.fedapay.com/v1';
}

function getPdo(): PDO {
    if (!extension_loaded('pdo_pgsql')) {
        throw new RuntimeException('Extension PHP pdo_pgsql non activée.');
    }
    $host = getEnvStr('PGHOST', '127.0.0.1');
    $port = getEnvStr('PGPORT', '5432');
    $dbname = getEnvStr('PGDATABASE');
    $user = getEnvStr('PGUSER');
    $password = (string)(getenv('PGPASSWORD') !== false ? getenv('PGPASSWORD') : '');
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

function ensureOrderPaymentColumns(PDO $pdo): void {
    $pdo->exec('ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_phone" text DEFAULT \'\'');
    $pdo->exec('ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'');
    $pdo->exec('ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_status" text DEFAULT \'\'');
    $pdo->exec('ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT \'\'');
    $pdo->exec('ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'');
}

function makeId(string $table): string {
    $prefix = preg_replace('/[^a-z]/', '', substr($table, 0, 4)) ?: 'rec';
    $ts = base_convert((string)(int)round(microtime(true) * 1000), 10, 36);
    $rand = substr(bin2hex(random_bytes(4)), 0, 5);
    return $prefix . '-' . $ts . '-' . $rand;
}

function splitCustomerName(string $fullName): array {
    $parts = preg_split('/\s+/', trim($fullName)) ?: [];
    $parts = array_values(array_filter($parts, static fn($p) => $p !== ''));
    if (count($parts) === 0) {
        return ['firstname' => 'Client', 'lastname' => 'WEMANTCHE'];
    }
    if (count($parts) === 1) {
        return ['firstname' => substr($parts[0], 0, 60), 'lastname' => 'Client'];
    }
    return [
        'firstname' => substr($parts[0], 0, 60),
        'lastname' => substr(implode(' ', array_slice($parts, 1)), 0, 80),
    ];
}

function normalizePhoneNumber(string $rawPhone): ?array {
    $cleaned = trim((string)preg_replace('/[\s().-]+/', '', $rawPhone));
    $digitsOnly = (string)preg_replace('/\D/', '', $cleaned);
    $len = strlen($digitsOnly);
    if ($len < 7 || $len > 16) {
        return null;
    }

    $country = 'bj';
    if (strpos($cleaned, '+229') === 0) $country = 'bj';
    elseif (strpos($cleaned, '+225') === 0) $country = 'ci';
    elseif (strpos($cleaned, '+221') === 0) $country = 'sn';
    elseif (strpos($cleaned, '+228') === 0) $country = 'tg';
    elseif (strpos($cleaned, '+237') === 0) $country = 'cm';
    elseif (strpos($cleaned, '+33') === 0) $country = 'fr';
    elseif (strpos($cleaned, '+226') === 0) $country = 'bf';
    elseif (strpos($cleaned, '+223') === 0) $country = 'ml';
    elseif (strpos($cleaned, '+227') === 0) $country = 'ne';

    return [
        'number' => (strpos($cleaned, '+') === 0) ? $cleaned : $digitsOnly,
        'country' => $country,
    ];
}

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

    $proto = 'https';
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $rawProto = strtolower(trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_PROTO'])[0]));
        $proto = ($rawProto === 'http') ? 'http' : 'https';
    } elseif (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off') {
        $proto = 'http';
    }

    $host = '';
    if (!empty($_SERVER['HTTP_X_FORWARDED_HOST'])) {
        $host = trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_HOST'])[0]);
    } elseif (!empty($_SERVER['HTTP_HOST'])) {
        $host = trim((string)$_SERVER['HTTP_HOST']);
    }

    if ($host === '' || !preg_match('/^[a-z0-9.-]+(?::\d+)?$/i', $host)) {
        return 'https://redaction.wemantche.com';
    }

    return $proto . '://' . $host;
}

function resolveEffectivePrice(array $product, array $categoryBySlug): int {
    $isFree = !empty($product['is_free']) && $product['is_free'] !== 'f';
    if ($isFree) {
        return 0;
    }

    $basePrice = max(0, (int)($product['price'] ?? 0));
    $catSlug = (string)($product['category'] ?? '');
    if ($catSlug !== '' && isset($categoryBySlug[$catSlug])) {
        $cat = $categoryBySlug[$catSlug];
        $promoEnabled = !empty($cat['promo_enabled']) && $cat['promo_enabled'] !== 'f';
        $catPromoPrice = (int)($cat['promo_price'] ?? 0);
        if ($promoEnabled && $catPromoPrice > 0) {
            return max(1, $catPromoPrice);
        }
    }

    $prodPromo = (int)($product['promo_price'] ?? 0);
    if ($prodPromo > 0 && $prodPromo < $basePrice) {
        return $prodPromo;
    }

    return $basePrice;
}

function computeOrderQuote(PDO $pdo, array $requestedItems, string $couponInput): array {
    $prodStmt = $pdo->query('SELECT "id", "title", "category", "price", "promo_price", "is_free", "status", "deleted" FROM "products" WHERE ("deleted" = false OR "deleted" IS NULL)');
    $productMap = [];
    foreach ($prodStmt->fetchAll() as $p) {
        if (!empty($p['status']) && $p['status'] !== 'publié') {
            continue;
        }
        $productMap[(string)$p['id']] = $p;
    }

    $catStmt = $pdo->query('SELECT "slug", "promo_enabled", "promo_price", "deleted" FROM "categories" WHERE ("deleted" = false OR "deleted" IS NULL)');
    $categoryBySlug = [];
    foreach ($catStmt->fetchAll() as $c) {
        $slug = (string)($c['slug'] ?? '');
        if ($slug !== '') {
            $categoryBySlug[$slug] = $c;
        }
    }

    $aggregatedQty = [];
    foreach ($requestedItems as $raw) {
        if (!is_array($raw) || empty($raw['id']) || !is_string($raw['id'])) {
            continue;
        }
        $id = trim($raw['id']);
        if ($id === '' || !isset($productMap[$id])) {
            continue;
        }
        $qty = isset($raw['qty']) && is_numeric($raw['qty']) ? (int)$raw['qty'] : 1;
        $qty = max(1, min(99, $qty));
        $aggregatedQty[$id] = min(99, ($aggregatedQty[$id] ?? 0) + $qty);
    }

    $items = [];
    $serializedItems = [];
    $rawSubtotal = 0.0;

    foreach ($aggregatedQty as $id => $qty) {
        $prod = $productMap[$id];
        $unitPrice = resolveEffectivePrice($prod, $categoryBySlug);
        $entry = [
            'id' => (string)$prod['id'],
            'title' => (string)$prod['title'],
            'price' => $unitPrice,
            'qty' => $qty,
        ];
        $items[] = $entry;
        $serializedItems[] = json_encode($entry, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $rawSubtotal += ($unitPrice * $qty);
    }

    $coupons = [
        'WELCOME10' => ['type' => 'percent', 'value' => 10],
        'ETUDIANT15' => ['type' => 'percent', 'value' => 15],
        'WEMA5000' => ['type' => 'fixed', 'value' => 5000],
    ];

    $normalizedCoupon = strtoupper(trim($couponInput));
    $couponDef = $coupons[$normalizedCoupon] ?? null;
    $rawDiscount = 0.0;
    if ($couponDef !== null) {
        if ($couponDef['type'] === 'percent') {
            $rawDiscount = ($rawSubtotal * $couponDef['value']) / 100.0;
        } else {
            $rawDiscount = min((float)$couponDef['value'], $rawSubtotal);
        }
    }

    $taxable = max(0.0, $rawSubtotal - $rawDiscount);
    $rawTax = $taxable * 0.18;
    $rawTotal = $taxable + $rawTax;

    return [
        'items' => $items,
        'serialized_items' => $serializedItems,
        'subtotal' => (int)round($rawSubtotal),
        'discount' => (int)round($rawDiscount),
        'tax' => (int)round($rawTax),
        'total' => (int)round($rawTotal),
        'coupon_code' => $couponDef !== null ? $normalizedCoupon : '',
    ];
}

function fedaPayRequest(string $method, string $endpoint, string $secretKey, string $mode, ?array $body = null): array {
    if (!function_exists('curl_init')) {
        throw new RuntimeException('Extension PHP cURL non activée sur le serveur.');
    }

    $url = getFedaPayApiBase($mode) . $endpoint;
    $ch = curl_init($url);
    $headers = [
        'Authorization: Bearer ' . $secretKey,
        'Content-Type: application/json',
        'Accept: application/json',
    ];

    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 8);
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    if ($method === 'POST') {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body !== null ? json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '{}');
    }

    $responseBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($responseBody === false) {
        throw new RuntimeException('Erreur réseau FedaPay : ' . $curlErr);
    }

    $decoded = json_decode((string)$responseBody, true);
    if (!is_array($decoded)) {
        $decoded = ['message' => (string)$responseBody];
    }

    if ($httpCode < 200 || $httpCode >= 300) {
        $msg = $decoded['message'] ?? ('Erreur API FedaPay (' . $httpCode . ')');
        if (empty($decoded['message']) && !empty($decoded['errors']) && is_array($decoded['errors'])) {
            $msg = implode(', ', array_map('strval', $decoded['errors']));
        }
        throw new RuntimeException((string)$msg, $httpCode);
    }

    return $decoded;
}

function extractTxObject(array $payload): ?array {
    if (isset($payload['v1/transaction']) && is_array($payload['v1/transaction'])) {
        return $payload['v1/transaction'];
    }
    if (isset($payload['transaction']) && is_array($payload['transaction'])) {
        return $payload['transaction'];
    }
    return $payload;
}

function verifyWebhookSignature(string $rawBody, string $signatureHeader, string $secret): bool {
    if ($signatureHeader === '' || $secret === '') {
        return false;
    }

    $timestamp = '';
    $signatures = [];
    foreach (explode(',', $signatureHeader) as $part) {
        $eq = strpos($part, '=');
        if ($eq === false) {
            continue;
        }
        $k = strtolower(trim(substr($part, 0, $eq)));
        $v = trim(substr($part, $eq + 1));
        if ($k === 't') {
            $timestamp = $v;
        }
        if ($k === 's' || $k === 'v1') {
            $signatures[] = $v;
        }
    }

    if ($timestamp === '' || empty($signatures) || !ctype_digit($timestamp)) {
        return false;
    }
    if (abs(time() - (int)$timestamp) > 300) {
        return false;
    }

    $expectedHex = hash_hmac('sha256', $timestamp . '.' . $rawBody, $secret);
    foreach ($signatures as $sig) {
        if (hash_equals($expectedHex, strtolower($sig))) {
            return true;
        }
    }
    return false;
}

function notifyAdminOrderPaid(PDO $pdo, array $order, bool $isFree): void {
    try {
        $orderNum = (string)($order['order_number'] ?? $order['id'] ?? '');
        if ($orderNum === '') {
            return;
        }
        $checkStmt = $pdo->prepare('SELECT "id", "title" FROM "notifications" WHERE LOWER("user_email") = \'admin@wemantche.com\' AND ("deleted" = false OR "deleted" IS NULL) LIMIT 100');
        $checkStmt->execute();
        foreach ($checkStmt->fetchAll() as $n) {
            $title = (string)($n['title'] ?? '');
            if (strpos($title, $orderNum) !== false && stripos($title, 'confirmé') !== false) {
                return;
            }
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $nowTs = time();
        $items = is_array($order['items']) ? $order['items'] : (json_decode((string)($order['items'] ?? '[]'), true) ?: []);
        $totalFormatted = number_format((float)($order['total'] ?? 0), 0, ',', ' ') . ' FCFA';
        $message = $isFree
            ? sprintf('Commande gratuite %s validée pour %s (%s) — %d article(s).', $orderNum, (string)$order['customer_name'], (string)$order['customer_email'], count($items))
            : sprintf('Paiement FedaPay de %s confirmé pour %s (%s) via %s.', $totalFormatted, (string)$order['customer_name'], (string)$order['customer_email'], (string)($order['payment_method'] ?: 'FedaPay'));

        $ins = $pdo->prepare('
            INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted")
            VALUES (:id, :user_email, :title, :message, :link, false, :created_ts, :created_at, :updated_at, false)
        ');
        $ins->execute([
            ':id' => makeId('notifications'),
            ':user_email' => 'admin@wemantche.com',
            ':title' => 'Paiement confirmé — ' . $orderNum,
            ':message' => $message,
            ':link' => '/admin',
            ':created_ts' => $nowTs,
            ':created_at' => $nowMs,
            ':updated_at' => $nowMs,
        ]);
    } catch (Throwable $e) {
        // Non-blocking notification
    }
}

function applyVerifiedTransactionToOrder(PDO $pdo, array $order, array $tx, string $txId): array {
    $txStatus = strtolower((string)($tx['status'] ?? ''));
    $txAmount = isset($tx['amount']) ? (float)$tx['amount'] : 0.0;
    $expectedTotal = max(0, (int)($order['total'] ?? 0));
    $amountMismatch = $expectedTotal > 0 && $txAmount < $expectedTotal;

    $nextOrderStatus = (string)($order['status'] ?: 'en attente');
    if (!$amountMismatch && ($txStatus === 'approved' || $txStatus === 'transferred')) {
        $nextOrderStatus = 'payée';
    } elseif ($txStatus === 'canceled' || $txStatus === 'declined' || $txStatus === 'refunded') {
        if ($order['status'] !== 'payée') {
            $nextOrderStatus = ($txStatus === 'refunded') ? 'remboursée' : 'annulée';
        }
    }

    $wasPaid = ($order['status'] ?? '') === 'payée';
    $nowMs = (int)round(microtime(true) * 1000);
    $upd = $pdo->prepare('
        UPDATE "orders"
        SET "status" = :status, "payment_ref" = :payment_ref, "updated_at" = :updated_at
        WHERE "id" = :id
    ');
    $upd->execute([
        ':status' => $nextOrderStatus,
        ':payment_ref' => $txId !== '' ? $txId : (string)($order['payment_ref'] ?? ''),
        ':updated_at' => $nowMs,
        ':id' => (string)$order['id'],
    ]);

    if ($nextOrderStatus === 'payée' && !$wasPaid) {
        notifyAdminOrderPaid($pdo, $order, false);
    }

    return [
        'tx_status' => $txStatus,
        'order_status' => $nextOrderStatus,
        'amount_mismatch' => $amountMismatch,
    ];
}

function notifyAdminCustomOrderPaid(PDO $pdo, array $order): void {
    try {
        $orderNum = (string)($order['order_number'] ?? $order['id'] ?? '');
        if ($orderNum === '') {
            return;
        }
        $checkStmt = $pdo->prepare('SELECT "id", "title" FROM "notifications" WHERE LOWER("user_email") = \'admin@wemantche.com\' AND ("deleted" = false OR "deleted" IS NULL) LIMIT 100');
        $checkStmt->execute();
        foreach ($checkStmt->fetchAll() as $n) {
            $title = (string)($n['title'] ?? '');
            if (strpos($title, $orderNum) !== false && stripos($title, 'sur mesure') !== false) {
                return;
            }
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $nowTs = time();
        $totalFormatted = number_format((float)($order['estimated_price'] ?? 0), 0, ',', ' ') . ' FCFA';
        $message = sprintf(
            '%s (%s) — %s (%d p.) · %s payé via %s.',
            (string)$order['customer_name'],
            (string)$order['customer_email'],
            (string)$order['doc_type'],
            (int)($order['pages'] ?? 0),
            $totalFormatted,
            (string)($order['payment_method'] ?: 'FedaPay')
        );

        $ins = $pdo->prepare('
            INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted")
            VALUES (:id, :user_email, :title, :message, :link, false, :created_ts, :created_at, :updated_at, false)
        ');
        $ins->execute([
            ':id' => makeId('notifications'),
            ':user_email' => 'admin@wemantche.com',
            ':title' => 'Commande sur mesure payée — ' . $orderNum,
            ':message' => $message,
            ':link' => '/admin',
            ':created_ts' => $nowTs,
            ':created_at' => $nowMs,
            ':updated_at' => $nowMs,
        ]);
    } catch (Throwable $e) {
        // Non-blocking notification
    }
}

function applyVerifiedTransactionToCustomOrder(PDO $pdo, array $order, array $tx, string $txId): array {
    $txStatus = strtolower((string)($tx['status'] ?? ''));
    $txAmount = isset($tx['amount']) ? (float)$tx['amount'] : 0.0;
    $expectedTotal = max(0, (int)($order['estimated_price'] ?? 0));
    $amountMismatch = $expectedTotal > 0 && $txAmount < $expectedTotal;

    $wasPaid = ($order['payment_status'] ?? '') === 'payée';
    $nextPaymentStatus = (string)($order['payment_status'] ?: 'en attente');
    $nextCustomStatus = (string)($order['status'] ?: 'en attente de paiement');

    if (!$amountMismatch && ($txStatus === 'approved' || $txStatus === 'transferred')) {
        $nextPaymentStatus = 'payée';
        if ($nextCustomStatus === '' || $nextCustomStatus === 'en attente de paiement' || $nextCustomStatus === 'annulée') {
            $nextCustomStatus = 'reçue';
        }
    } elseif ($txStatus === 'canceled' || $txStatus === 'declined' || $txStatus === 'refunded') {
        if (!$wasPaid) {
            $nextPaymentStatus = ($txStatus === 'refunded') ? 'remboursée' : 'annulée';
            $nextCustomStatus = 'annulée';
        }
    }

    $nowMs = (int)round(microtime(true) * 1000);
    $upd = $pdo->prepare('
        UPDATE "custom_orders"
        SET "status" = :status, "payment_status" = :payment_status, "payment_ref" = :payment_ref, "updated_at" = :updated_at
        WHERE "id" = :id
    ');
    $upd->execute([
        ':status' => $nextCustomStatus,
        ':payment_status' => $nextPaymentStatus,
        ':payment_ref' => $txId !== '' ? $txId : (string)($order['payment_ref'] ?? ''),
        ':updated_at' => $nowMs,
        ':id' => (string)$order['id'],
    ]);

    if ($nextPaymentStatus === 'payée' && !$wasPaid) {
        notifyAdminCustomOrderPaid($pdo, $order);
    }

    return [
        'tx_status' => $txStatus,
        'order_status' => $nextPaymentStatus,
        'custom_status' => $nextCustomStatus,
        'amount_mismatch' => $amountMismatch,
    ];
}

function computeCustomQuote(array $docType, int $pages, array $deadline, array $extras): int {
    $base = max(0, (int)($docType['fixed_price'] ?? 0));
    $threshold = (int)($docType['page_threshold'] ?? 0);
    $extraPageFee = (int)($docType['extra_page_fee'] ?? 0);
    $pagesFee = ($threshold > 0 && $pages > $threshold) ? (($pages - $threshold) * $extraPageFee) : 0;
    $pct = (int)($deadline['fee_percent'] ?? 0);
    $fixed = (int)($deadline['fee_fixed'] ?? 0);
    $deadlineFee = (int)round(($base + $pagesFee) * ($pct / 100.0)) + $fixed;

    $extrasCatalog = [
        'Analyse statistique' => 15000,
        'Présentation PowerPoint' => 8000,
        'Rapport anti-plagiat' => 5000,
        'Mise en page premium' => 7000,
    ];
    $extrasFee = 0;
    $seen = [];
    foreach ($extras as $label) {
        $lbl = (string)$label;
        if (isset($extrasCatalog[$lbl]) && !isset($seen[$lbl])) {
            $seen[$lbl] = true;
            $extrasFee += $extrasCatalog[$lbl];
        }
    }
    return (int)(round(($base + $pagesFee + $deadlineFee + $extrasFee) / 500.0) * 500);
}

$action = isset($_GET['__action']) ? trim((string)$_GET['__action']) : '';
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($action === 'config' && $method === 'GET') {
    $secretKey = getFedaPaySecretKey();
    sendJson(200, [
        'configured' => $secretKey !== '',
        'mode' => resolveFedaPayMode($secretKey),
    ]);
}

try {
    $pdo = getPdo();
    try {
        $pdo->query('SELECT "customer_phone", "payment_ref" FROM "orders" LIMIT 1');
        $pdo->query('SELECT "payment_status", "payment_method", "payment_ref" FROM "custom_orders" LIMIT 1');
    } catch (PDOException $colErr) {
        if ((string)$colErr->getCode() === '42703') {
            ensureOrderPaymentColumns($pdo);
        }
    }

    if ($action === 'create-transaction' && $method === 'POST') {
        $rawBody = file_get_contents('php://input');
        $body = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : [];
        if (!is_array($body)) {
            sendJson(400, ['error' => 'Requête JSON invalide.']);
        }

        $customerName = substr(trim((string)($body['customer_name'] ?? '')), 0, 120);
        $customerEmail = substr(trim((string)($body['customer_email'] ?? '')), 0, 160);
        $customerPhone = substr(trim((string)($body['customer_phone'] ?? '')), 0, 40);
        $paymentMethodRaw = substr(trim((string)($body['payment_method'] ?? 'FedaPay')), 0, 60);
        $couponCode = substr(trim((string)($body['coupon_code'] ?? '')), 0, 40);
        $rawItems = isset($body['items']) && is_array($body['items']) ? $body['items'] : [];

        if ($customerName === '' || $customerEmail === '' || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL)) {
            sendJson(400, ['error' => 'Veuillez renseigner un nom et une adresse email valides.']);
        }
        if (empty($rawItems)) {
            sendJson(400, ['error' => 'Votre panier est vide.']);
        }

        $quote = computeOrderQuote($pdo, $rawItems, $couponCode);
        if (empty($quote['items'])) {
            sendJson(400, ['error' => 'Aucun document valide trouvé dans votre panier.']);
        }

        $orderNumber = sprintf('WM-%s-%d', date('Y'), random_int(1000, 9999));
        $nowMs = (int)round(microtime(true) * 1000);
        $orderId = makeId('orders');

        if ($quote['total'] <= 0) {
            $freeRef = 'FREE-' . $orderNumber;
            $ins = $pdo->prepare('
                INSERT INTO "orders" (
                    "id", "order_number", "customer_name", "customer_email", "customer_phone",
                    "items", "subtotal", "discount", "tax", "total", "coupon_code",
                    "payment_method", "payment_ref", "status", "created_at", "updated_at", "deleted"
                ) VALUES (
                    :id, :order_number, :customer_name, :customer_email, :customer_phone,
                    CAST(:items AS jsonb), :subtotal, :discount, :tax, 0, :coupon_code,
                    \'Gratuit\', :payment_ref, \'payée\', :created_at, :updated_at, false
                )
            ');
            $ins->execute([
                ':id' => $orderId,
                ':order_number' => $orderNumber,
                ':customer_name' => $customerName,
                ':customer_email' => $customerEmail,
                ':customer_phone' => $customerPhone,
                ':items' => json_encode($quote['serialized_items'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':subtotal' => $quote['subtotal'],
                ':discount' => $quote['discount'],
                ':tax' => $quote['tax'],
                ':coupon_code' => $quote['coupon_code'],
                ':payment_ref' => $freeRef,
                ':created_at' => $nowMs,
                ':updated_at' => $nowMs,
            ]);
            notifyAdminOrderPaid($pdo, [
                'id' => $orderId,
                'order_number' => $orderNumber,
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'items' => $quote['serialized_items'],
                'total' => 0,
                'payment_method' => 'Gratuit',
            ], true);
            sendJson(201, [
                'ok' => true,
                'free' => true,
                'order_id' => $orderId,
                'order_number' => $orderNumber,
                'total' => 0,
            ]);
        }

        $secretKey = getFedaPaySecretKey();
        if ($secretKey === '') {
            sendJson(503, [
                'code' => 'FEDAPAY_NOT_CONFIGURED',
                'error' => 'Le paiement en ligne FedaPay n’est pas encore configuré sur le serveur (clé FEDAPAY_SECRET_KEY manquante).',
            ]);
        }

        $mode = resolveFedaPayMode($secretKey);
        $allowedMethods = ['Mobile Money', 'Fedapay', 'FedaPay', 'Carte bancaire'];
        $paymentMethod = in_array($paymentMethodRaw, $allowedMethods, true) ? $paymentMethodRaw : 'FedaPay';

        $ins = $pdo->prepare('
            INSERT INTO "orders" (
                "id", "order_number", "customer_name", "customer_email", "customer_phone",
                "items", "subtotal", "discount", "tax", "total", "coupon_code",
                "payment_method", "payment_ref", "status", "created_at", "updated_at", "deleted"
            ) VALUES (
                :id, :order_number, :customer_name, :customer_email, :customer_phone,
                CAST(:items AS jsonb), :subtotal, :discount, :tax, :total, :coupon_code,
                :payment_method, \'\', \'en attente\', :created_at, :updated_at, false
            )
        ');
        $ins->execute([
            ':id' => $orderId,
            ':order_number' => $orderNumber,
            ':customer_name' => $customerName,
            ':customer_email' => $customerEmail,
            ':customer_phone' => $customerPhone,
            ':items' => json_encode($quote['serialized_items'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':subtotal' => $quote['subtotal'],
            ':discount' => $quote['discount'],
            ':tax' => $quote['tax'],
            ':total' => $quote['total'],
            ':coupon_code' => $quote['coupon_code'],
            ':payment_method' => $paymentMethod,
            ':created_at' => $nowMs,
            ':updated_at' => $nowMs,
        ]);

        $origin = resolveSafeOrigin();
        $callbackUrl = sprintf(
            '%s/confirmation?type=order&order_id=%s&num=%s&total=%d',
            $origin,
            rawurlencode($orderId),
            rawurlencode($orderNumber),
            $quote['total']
        );
        $nameParts = splitCustomerName($customerName);
        $customerPayload = [
            'firstname' => $nameParts['firstname'],
            'lastname' => $nameParts['lastname'],
            'email' => $customerEmail,
        ];
        $phoneObj = normalizePhoneNumber($customerPhone);
        if ($phoneObj !== null) {
            $customerPayload['phone_number'] = $phoneObj;
        }

        try {
            $count = count($quote['items']);
            $txResp = fedaPayRequest('POST', '/transactions', $secretKey, $mode, [
                'description' => sprintf('Commande %s — WEMANTCHE REDACTION (%d article%s)', $orderNumber, $count, $count > 1 ? 's' : ''),
                'amount' => $quote['total'],
                'currency' => ['iso' => 'XOF'],
                'callback_url' => $callbackUrl,
                'custom_metadata' => [
                    'order_id' => $orderId,
                    'order_number' => $orderNumber,
                ],
                'customer' => $customerPayload,
            ]);

            $txObj = extractTxObject($txResp);
            $txId = trim((string)($txObj['id'] ?? ''));
            if ($txId === '') {
                throw new RuntimeException('Identifiant de transaction FedaPay manquant.');
            }

            $tokenResp = fedaPayRequest('POST', '/transactions/' . rawurlencode($txId) . '/token', $secretKey, $mode, []);
            $paymentUrl = trim((string)($tokenResp['url'] ?? ($txObj['payment_url'] ?? '')));
            if ($paymentUrl === '' || !preg_match('/^https?:\/\//i', $paymentUrl)) {
                throw new RuntimeException('Lien de paiement FedaPay indisponible.');
            }

            $upd = $pdo->prepare('UPDATE "orders" SET "payment_ref" = :ref, "updated_at" = :updated_at WHERE "id" = :id');
            $upd->execute([
                ':ref' => $txId,
                ':updated_at' => (int)round(microtime(true) * 1000),
                ':id' => $orderId,
            ]);

            sendJson(201, [
                'ok' => true,
                'free' => false,
                'mode' => $mode,
                'order_id' => $orderId,
                'order_number' => $orderNumber,
                'total' => $quote['total'],
                'tx_id' => $txId,
                'payment_url' => $paymentUrl,
            ]);
        } catch (Throwable $apiErr) {
            $cancelStmt = $pdo->prepare('UPDATE "orders" SET "status" = \'annulée\', "updated_at" = :updated_at WHERE "id" = :id');
            $cancelStmt->execute([
                ':updated_at' => (int)round(microtime(true) * 1000),
                ':id' => $orderId,
            ]);
            error_log('[fedapay.php create-transaction] API error: ' . $apiErr->getMessage());
            sendJson(502, [
                'error' => $apiErr->getMessage() ?: 'Impossible d’initialiser le paiement auprès de FedaPay.',
            ]);
        }
    }

    if ($action === 'create-custom-transaction' && $method === 'POST') {
        $rawBody = file_get_contents('php://input');
        $body = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : [];
        if (!is_array($body)) {
            sendJson(400, ['error' => 'Requête JSON invalide.']);
        }

        $existingOrderId = trim((string)($body['existing_order_id'] ?? ''));
        $customerName = substr(trim((string)($body['customer_name'] ?? '')), 0, 120);
        $customerEmail = substr(trim((string)($body['customer_email'] ?? '')), 0, 160);
        $phone = substr(trim((string)($body['phone'] ?? '')), 0, 40);
        $docTypeId = trim((string)($body['doc_type_id'] ?? ''));
        $deadlineId = trim((string)($body['deadline_id'] ?? ''));
        $subject = substr(trim((string)($body['subject'] ?? '')), 0, 300);
        $level = substr(trim((string)($body['level'] ?? 'Licence')), 0, 80);
        $language = substr(trim((string)($body['language'] ?? 'Français')), 0, 40);
        $format = substr(trim((string)($body['format'] ?? 'PDF + Word')), 0, 80);
        $instructions = substr(trim((string)($body['instructions'] ?? '')), 0, 8000);
        $extras = [];
        if (!empty($body['extras']) && is_array($body['extras'])) {
            foreach ($body['extras'] as $ex) {
                $lbl = trim((string)$ex);
                if ($lbl !== '') {
                    $extras[] = $lbl;
                }
            }
        }
        $paymentMethodRaw = substr(trim((string)($body['payment_method'] ?? 'FedaPay')), 0, 60);
        $allowedMethods = ['Mobile Money', 'Fedapay', 'FedaPay', 'Carte bancaire'];
        $paymentMethod = in_array($paymentMethodRaw, $allowedMethods, true) ? $paymentMethodRaw : 'FedaPay';

        $secretKey = getFedaPaySecretKey();
        if ($secretKey === '') {
            sendJson(503, [
                'code' => 'FEDAPAY_NOT_CONFIGURED',
                'error' => 'Le paiement en ligne FedaPay n’est pas encore configuré sur le serveur (clé FEDAPAY_SECRET_KEY manquante).',
            ]);
        }

        $nowMs = (int)round(microtime(true) * 1000);
        $order = null;
        $totalAmount = 0;

        if ($existingOrderId !== '') {
            $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $stmt->execute([':id' => $existingOrderId]);
            $order = $stmt->fetch() ?: null;
            if ($order === null) {
                sendJson(404, ['error' => 'Commande sur mesure introuvable.']);
            }
            if (($order['payment_status'] ?? '') === 'payée') {
                sendJson(400, ['error' => 'Cette commande sur mesure a déjà été payée.']);
            }
            $totalAmount = max(0, (int)($order['estimated_price'] ?? 0));
            $upd = $pdo->prepare('UPDATE "custom_orders" SET "payment_method" = :pm, "payment_status" = \'en attente\', "status" = \'en attente de paiement\', "updated_at" = :updated_at WHERE "id" = :id');
            $upd->execute([
                ':pm' => $paymentMethod,
                ':updated_at' => $nowMs,
                ':id' => (string)$order['id'],
            ]);
        } else {
            if ($customerName === '' || $customerEmail === '' || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL) || $phone === '') {
                sendJson(400, ['error' => 'Veuillez renseigner votre nom, email et téléphone.']);
            }
            if ($subject === '' || $instructions === '' || $docTypeId === '') {
                sendJson(400, ['error' => 'Veuillez compléter les informations du document sur mesure.']);
            }

            $dtStmt = $pdo->prepare('SELECT * FROM "doc_types" WHERE "id" = :id AND "active" = true AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $dtStmt->execute([':id' => $docTypeId]);
            $docType = $dtStmt->fetch() ?: null;
            if ($docType === null) {
                sendJson(400, ['error' => 'Type de document invalide.']);
            }

            $deadline = null;
            if ($deadlineId !== '') {
                $dlStmt = $pdo->prepare('SELECT * FROM "deadlines" WHERE "id" = :id AND "active" = true AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $dlStmt->execute([':id' => $deadlineId]);
                $deadline = $dlStmt->fetch() ?: null;
            }
            if ($deadline === null) {
                $dlStmt = $pdo->query('SELECT * FROM "deadlines" WHERE "active" = true AND ("deleted" = false OR "deleted" IS NULL) ORDER BY "sort_order" ASC LIMIT 1');
                $deadline = $dlStmt->fetch() ?: ['label' => 'Standard', 'fee_percent' => 0, 'fee_fixed' => 0];
            }

            $minPages = max(1, (int)($docType['min_pages'] ?? 1));
            $maxPages = max($minPages, (int)($docType['max_pages'] ?? 150));
            $reqPages = isset($body['pages']) && is_numeric($body['pages']) ? (int)round((float)$body['pages']) : $minPages;
            $clampedPages = max($minPages, min($maxPages, $reqPages));

            $totalAmount = computeCustomQuote($docType, $clampedPages, $deadline, $extras);
            if ($totalAmount <= 0) {
                sendJson(400, ['error' => 'Montant de commande sur mesure invalide.']);
            }

            $orderId = makeId('custom_orders');
            $orderNumber = sprintf('WM-SM-%s-%d', date('Y'), random_int(1000, 9999));
            $ins = $pdo->prepare('
                INSERT INTO "custom_orders" (
                    "id", "order_number", "customer_name", "customer_email", "phone",
                    "doc_type", "subject", "level", "language", "pages", "deadline", "format",
                    "options", "instructions", "estimated_price", "status",
                    "payment_status", "payment_method", "payment_ref", "assigned_to",
                    "created_at", "updated_at", "deleted"
                ) VALUES (
                    :id, :order_number, :customer_name, :customer_email, :phone,
                    :doc_type, :subject, :level, :language, :pages, :deadline, :format,
                    CAST(:options AS jsonb), :instructions, :estimated_price, \'en attente de paiement\',
                    \'en attente\', :payment_method, \'\', \'\',
                    :created_at, :updated_at, false
                )
            ');
            $ins->execute([
                ':id' => $orderId,
                ':order_number' => $orderNumber,
                ':customer_name' => $customerName,
                ':customer_email' => $customerEmail,
                ':phone' => $phone,
                ':doc_type' => (string)$docType['name'],
                ':subject' => $subject,
                ':level' => $level,
                ':language' => $language,
                ':pages' => $clampedPages,
                ':deadline' => (string)($deadline['label'] ?? 'Standard'),
                ':format' => $format,
                ':options' => json_encode($extras, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':instructions' => $instructions,
                ':estimated_price' => $totalAmount,
                ':payment_method' => $paymentMethod,
                ':created_at' => $nowMs,
                ':updated_at' => $nowMs,
            ]);
            $order = [
                'id' => $orderId,
                'order_number' => $orderNumber,
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'phone' => $phone,
                'doc_type' => (string)$docType['name'],
                'pages' => $clampedPages,
                'estimated_price' => $totalAmount,
            ];
        }

        $mode = resolveFedaPayMode($secretKey);
        $origin = resolveSafeOrigin();
        $callbackUrl = sprintf(
            '%s/confirmation?type=custom&order_id=%s&num=%s&total=%d',
            $origin,
            rawurlencode((string)$order['id']),
            rawurlencode((string)$order['order_number']),
            $totalAmount
        );
        $nameParts = splitCustomerName((string)($order['customer_name'] ?? $customerName));
        $customerPayload = [
            'firstname' => $nameParts['firstname'],
            'lastname' => $nameParts['lastname'],
            'email' => (string)($order['customer_email'] ?? $customerEmail),
        ];
        $phoneObj = normalizePhoneNumber((string)($order['phone'] ?? $phone));
        if ($phoneObj !== null) {
            $customerPayload['phone_number'] = $phoneObj;
        }

        try {
            $txResp = fedaPayRequest('POST', '/transactions', $secretKey, $mode, [
                'description' => sprintf('Commande sur mesure %s — %s (%d p.)', (string)$order['order_number'], (string)$order['doc_type'], (int)$order['pages']),
                'amount' => $totalAmount,
                'currency' => ['iso' => 'XOF'],
                'callback_url' => $callbackUrl,
                'custom_metadata' => [
                    'order_id' => (string)$order['id'],
                    'order_number' => (string)$order['order_number'],
                    'order_kind' => 'custom',
                ],
                'customer' => $customerPayload,
            ]);

            $txObj = extractTxObject($txResp);
            $txId = trim((string)($txObj['id'] ?? ''));
            if ($txId === '') {
                throw new RuntimeException('Identifiant de transaction FedaPay manquant.');
            }

            $tokenResp = fedaPayRequest('POST', '/transactions/' . rawurlencode($txId) . '/token', $secretKey, $mode, []);
            $paymentUrl = trim((string)($tokenResp['url'] ?? ($txObj['payment_url'] ?? '')));
            if ($paymentUrl === '' || !preg_match('/^https?:\/\//i', $paymentUrl)) {
                throw new RuntimeException('Lien de paiement FedaPay indisponible.');
            }

            $upd = $pdo->prepare('UPDATE "custom_orders" SET "payment_ref" = :ref, "updated_at" = :updated_at WHERE "id" = :id');
            $upd->execute([
                ':ref' => $txId,
                ':updated_at' => (int)round(microtime(true) * 1000),
                ':id' => (string)$order['id'],
            ]);

            sendJson(201, [
                'ok' => true,
                'free' => false,
                'mode' => $mode,
                'order_kind' => 'custom',
                'order_id' => (string)$order['id'],
                'order_number' => (string)$order['order_number'],
                'total' => $totalAmount,
                'tx_id' => $txId,
                'payment_url' => $paymentUrl,
            ]);
        } catch (Throwable $apiErr) {
            $cancelStmt = $pdo->prepare('UPDATE "custom_orders" SET "status" = \'annulée\', "payment_status" = \'annulée\', "updated_at" = :updated_at WHERE "id" = :id');
            $cancelStmt->execute([
                ':updated_at' => (int)round(microtime(true) * 1000),
                ':id' => (string)$order['id'],
            ]);
            error_log('[fedapay.php create-custom-transaction] API error: ' . $apiErr->getMessage());
            sendJson(502, [
                'error' => $apiErr->getMessage() ?: 'Impossible d’initialiser le paiement auprès de FedaPay.',
            ]);
        }
    }

    if ($action === 'verify' && $method === 'POST') {
        $rawBody = file_get_contents('php://input');
        $body = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : [];
        if (!is_array($body)) {
            $body = [];
        }

        $orderId = trim((string)($body['order_id'] ?? ''));
        $requestedTxId = trim((string)($body['tx_id'] ?? ''));
        $requestedKind = trim((string)($body['order_kind'] ?? ''));

        $targetKind = ($requestedKind === 'custom') ? 'custom' : 'catalog';
        $order = null;

        if ($requestedKind === 'custom') {
            if ($orderId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':id' => $orderId]);
                $order = $stmt->fetch() ?: null;
            } elseif ($requestedTxId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':ref' => $requestedTxId]);
                $order = $stmt->fetch() ?: null;
            }
        } else {
            if ($orderId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':id' => $orderId]);
                $order = $stmt->fetch() ?: null;
            } elseif ($requestedTxId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':ref' => $requestedTxId]);
                $order = $stmt->fetch() ?: null;
            }
            if ($order === null && $requestedKind === '') {
                if ($orderId !== '') {
                    $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                    $stmt->execute([':id' => $orderId]);
                    $order = $stmt->fetch() ?: null;
                } elseif ($requestedTxId !== '') {
                    $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                    $stmt->execute([':ref' => $requestedTxId]);
                    $order = $stmt->fetch() ?: null;
                }
                if ($order !== null) {
                    $targetKind = 'custom';
                }
            }
        }

        if ($order === null) {
            sendJson(404, ['error' => 'Commande introuvable.']);
        }

        $expectedTotal = $targetKind === 'custom' ? (int)($order['estimated_price'] ?? 0) : (int)($order['total'] ?? 0);
        if ($targetKind === 'catalog' && $expectedTotal <= 0 && ($order['status'] ?? '') === 'payée') {
            sendJson(200, [
                'ok' => true,
                'verified' => true,
                'order_kind' => 'catalog',
                'status' => 'approved',
                'order_status' => 'payée',
                'order_id' => $order['id'],
                'order_number' => $order['order_number'],
                'total' => 0,
            ]);
        }

        $txId = trim((string)($order['payment_ref'] ?: $requestedTxId));
        if ($txId === '') {
            sendJson(400, ['error' => 'Aucune référence de transaction FedaPay associée à cette commande.']);
        }

        $secretKey = getFedaPaySecretKey();
        if ($secretKey === '') {
            sendJson(503, [
                'code' => 'FEDAPAY_NOT_CONFIGURED',
                'error' => 'Le paiement FedaPay n’est pas configuré sur le serveur.',
            ]);
        }

        $mode = resolveFedaPayMode($secretKey);
        $txResp = fedaPayRequest('GET', '/transactions/' . rawurlencode($txId), $secretKey, $mode);
        $txObj = extractTxObject($txResp);
        if ($txObj === null) {
            sendJson(502, ['error' => 'Réponse FedaPay invalide lors de la vérification.']);
        }

        $metaOrderId = trim((string)($txObj['custom_metadata']['order_id'] ?? ''));
        if ($metaOrderId !== '' && $metaOrderId !== (string)$order['id']) {
            sendJson(403, ['error' => 'Cette transaction ne correspond pas à la commande demandée.']);
        }
        if (trim((string)($order['payment_ref'] ?? '')) === '' && $metaOrderId === '') {
            sendJson(403, ['error' => 'Référence de transaction non vérifiable pour cette commande.']);
        }

        if ($targetKind === 'custom') {
            $applied = applyVerifiedTransactionToCustomOrder($pdo, $order, $txObj, $txId);
            if ($applied['amount_mismatch']) {
                sendJson(400, [
                    'ok' => false,
                    'verified' => false,
                    'order_kind' => 'custom',
                    'status' => $applied['tx_status'],
                    'order_status' => $applied['order_status'],
                    'custom_status' => $applied['custom_status'],
                    'order_id' => $order['id'],
                    'order_number' => $order['order_number'],
                    'total' => $expectedTotal,
                    'error' => 'Le montant payé ne correspond pas au total de la commande.',
                ]);
            }
            sendJson(200, [
                'ok' => true,
                'verified' => $applied['order_status'] === 'payée',
                'order_kind' => 'custom',
                'status' => $applied['tx_status'],
                'order_status' => $applied['order_status'],
                'custom_status' => $applied['custom_status'],
                'order_id' => $order['id'],
                'order_number' => $order['order_number'],
                'total' => $expectedTotal,
                'tx_id' => $txId,
            ]);
        }

        $applied = applyVerifiedTransactionToOrder($pdo, $order, $txObj, $txId);
        if ($applied['amount_mismatch']) {
            sendJson(400, [
                'ok' => false,
                'verified' => false,
                'order_kind' => 'catalog',
                'status' => $applied['tx_status'],
                'order_status' => $applied['order_status'],
                'order_id' => $order['id'],
                'order_number' => $order['order_number'],
                'total' => $expectedTotal,
                'error' => 'Le montant payé ne correspond pas au total de la commande.',
            ]);
        }

        sendJson(200, [
            'ok' => true,
            'verified' => $applied['order_status'] === 'payée',
            'order_kind' => 'catalog',
            'status' => $applied['tx_status'],
            'order_status' => $applied['order_status'],
            'order_id' => $order['id'],
            'order_number' => $order['order_number'],
            'total' => $expectedTotal,
            'tx_id' => $txId,
        ]);
    }

    if ($action === 'webhook' && $method === 'POST') {
        $rawBody = (string)file_get_contents('php://input');
        $webhookSecret = getFedaPayWebhookSecret();
        $sigHeader = (string)($_SERVER['HTTP_X_FEDAPAY_SIGNATURE'] ?? '');

        if ($webhookSecret !== '' && !verifyWebhookSignature($rawBody, $sigHeader, $webhookSecret)) {
            sendJson(401, ['error' => 'Signature webhook FedaPay invalide.']);
        }

        $payload = $rawBody !== '' ? json_decode($rawBody, true) : [];
        if (!is_array($payload)) {
            sendJson(400, ['error' => 'Payload webhook JSON invalide.']);
        }

        $eventEntity = $payload['entity'] ?? ($payload['data']['object'] ?? ($payload['object'] ?? ($payload['transaction'] ?? [])));
        if (!is_array($eventEntity)) {
            $eventEntity = [];
        }
        $txId = trim((string)($eventEntity['id'] ?? ''));
        $metaOrderId = trim((string)($eventEntity['custom_metadata']['order_id'] ?? ''));

        if ($txId === '' && $metaOrderId === '') {
            sendJson(200, ['received' => true, 'ignored' => true]);
        }

        $secretKey = getFedaPaySecretKey();
        $mode = resolveFedaPayMode($secretKey);
        $verifiedTx = $eventEntity;
        if ($secretKey !== '' && $txId !== '') {
            $fetched = fedaPayRequest('GET', '/transactions/' . rawurlencode($txId), $secretKey, $mode);
            $extracted = extractTxObject($fetched);
            if ($extracted !== null) {
                $verifiedTx = $extracted;
            }
        }

        $resolvedOrderId = trim((string)($verifiedTx['custom_metadata']['order_id'] ?? $metaOrderId));
        $metaKind = trim((string)($verifiedTx['custom_metadata']['order_kind'] ?? ($eventEntity['custom_metadata']['order_kind'] ?? '')));
        $targetKind = ($metaKind === 'custom') ? 'custom' : 'catalog';
        $order = null;

        if ($targetKind === 'custom') {
            if ($resolvedOrderId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':id' => $resolvedOrderId]);
                $order = $stmt->fetch() ?: null;
            }
            if ($order === null && $txId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':ref' => $txId]);
                $order = $stmt->fetch() ?: null;
            }
        } else {
            if ($resolvedOrderId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':id' => $resolvedOrderId]);
                $order = $stmt->fetch() ?: null;
            }
            if ($order === null && $txId !== '') {
                $stmt = $pdo->prepare('SELECT * FROM "orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $stmt->execute([':ref' => $txId]);
                $order = $stmt->fetch() ?: null;
            }
            if ($order === null) {
                if ($resolvedOrderId !== '') {
                    $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                    $stmt->execute([':id' => $resolvedOrderId]);
                    $order = $stmt->fetch() ?: null;
                }
                if ($order === null && $txId !== '') {
                    $stmt = $pdo->prepare('SELECT * FROM "custom_orders" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                    $stmt->execute([':ref' => $txId]);
                    $order = $stmt->fetch() ?: null;
                }
                if ($order !== null) {
                    $targetKind = 'custom';
                }
            }
        }

        if ($order === null) {
            sendJson(200, ['received' => true, 'matched' => false]);
        }

        $ref = $txId !== '' ? $txId : (string)($order['payment_ref'] ?? '');
        if ($targetKind === 'custom') {
            applyVerifiedTransactionToCustomOrder($pdo, $order, $verifiedTx, $ref);
        } else {
            applyVerifiedTransactionToOrder($pdo, $order, $verifiedTx, $ref);
        }
        sendJson(200, ['received' => true, 'matched' => true, 'order_kind' => $targetKind]);
    }

    sendJson(404, ['error' => 'Action FedaPay inconnue.']);
} catch (Throwable $e) {
    error_log('[fedapay.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur lors du traitement FedaPay.']);
}
