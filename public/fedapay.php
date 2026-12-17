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
require_once __DIR__ . '/mailer_lib.php';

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
    $val = getEnvStr('FEDAPAY_WEBHOOK_SECRET');
    // A FedaPay webhook signing secret starts with wh_...; ignore if a URL was pasted by mistake.
    if ($val === '' || preg_match('/^https?:\/\//i', $val)) {
        return '';
    }
    return $val;
}

function detectFedaPayEnvMismatch(string $secretKey): ?string {
    if ($secretKey === '') {
        return null;
    }
    $envMode = strtolower(getEnvStr('FEDAPAY_ENV'));
    if (($envMode === 'sandbox' || $envMode === 'test') && strpos($secretKey, 'sk_live_') === 0) {
        return 'Configuration FedaPay incohérente : FEDAPAY_ENV=sandbox alors que FEDAPAY_SECRET_KEY commence par sk_live_ (production). Utilisez une clé sk_sandbox_... pour tester, ou mettez FEDAPAY_ENV=live.';
    }
    if (($envMode === 'live' || $envMode === 'production') && strpos($secretKey, 'sk_sandbox_') === 0) {
        return 'Configuration FedaPay incohérente : FEDAPAY_ENV=live alors que FEDAPAY_SECRET_KEY commence par sk_sandbox_ (test). Utilisez une clé sk_live_... en production, ou mettez FEDAPAY_ENV=sandbox.';
    }
    return null;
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

function getExistingColumns(PDO $pdo, string $table, bool $refresh = false): array {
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
    } catch (Throwable $e) {
        // Fallback: empty map lets callers skip optional columns safely
    }
    $cache[$table] = $cols;
    return $cols;
}

function ensureOrderPaymentColumns(PDO $pdo): void {
    static $attempted = false;
    if ($attempted) {
        return;
    }
    $attempted = true;

    $orderCols = getExistingColumns($pdo, 'orders');
    $customCols = getExistingColumns($pdo, 'custom_orders');
    $catCols = getExistingColumns($pdo, 'categories');

    $alters = [];
    if (!isset($orderCols['customer_phone'])) {
        $alters[] = ['orders', 'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_phone" text DEFAULT \'\''];
    }
    if (!isset($orderCols['payment_ref'])) {
        $alters[] = ['orders', 'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\''];
    }
    if (!isset($customCols['doc_type_id'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "doc_type_id" text DEFAULT \'\''];
    }
    if (!isset($customCols['deadline_id'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "deadline_id" text DEFAULT \'\''];
    }
    $docCols = getExistingColumns($pdo, 'doc_types');
    if (!isset($docCols['delay_express'])) {
        $alters[] = ['doc_types', 'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_express" text DEFAULT \'\''];
    }
    if (!isset($docCols['delay_standard'])) {
        $alters[] = ['doc_types', 'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_standard" text DEFAULT \'\''];
    }
    if (!isset($docCols['delay_prolonge'])) {
        $alters[] = ['doc_types', 'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_prolonge" text DEFAULT \'\''];
    }
    $dlCols = getExistingColumns($pdo, 'deadlines');
    if (!isset($dlCols['badge'])) {
        $alters[] = ['deadlines', 'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "badge" text DEFAULT \'\''];
    }
    if (!isset($dlCols['description'])) {
        $alters[] = ['deadlines', 'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "description" text DEFAULT \'\''];
    }
    if (!isset($customCols['city'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "city" text DEFAULT \'\''];
    }
    if (!isset($customCols['preferred_contact'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "preferred_contact" text DEFAULT \'\''];
    }
    if (!isset($customCols['indicative_quote'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "indicative_quote" boolean DEFAULT false'];
    }
    if (!isset($customCols['answers'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "answers" jsonb DEFAULT \'{}\'::jsonb NOT NULL'];
    }
    if (!isset($customCols['sections_snapshot'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "sections_snapshot" jsonb DEFAULT \'[]\'::jsonb NOT NULL'];
    }
    if (!isset($customCols['applied_rules'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "applied_rules" jsonb DEFAULT \'[]\'::jsonb NOT NULL'];
    }
    if (!isset($customCols['status_history'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "status_history" jsonb DEFAULT \'[]\'::jsonb NOT NULL'];
    }
    if (!isset($customCols['payment_status'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_status" text DEFAULT \'\''];
    }
    if (!isset($customCols['payment_method'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT \'\''];
    }
    if (!isset($customCols['payment_ref'])) {
        $alters[] = ['custom_orders', 'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\''];
    }
    if (!isset($catCols['promo_enabled'])) {
        $alters[] = ['categories', 'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_enabled" boolean DEFAULT false'];
    }
    if (!isset($catCols['promo_price'])) {
        $alters[] = ['categories', 'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_price" integer DEFAULT 0'];
    }

    $refreshedTables = [];
    foreach ($alters as [$tbl, $sql]) {
        try {
            $pdo->exec($sql);
            $refreshedTables[$tbl] = true;
        } catch (Throwable $e) {
            // Ignored when PGUSER is not the table owner (SQLSTATE 42501); fedapay_transactions + column filtering handle it cleanly.
        }
    }
    foreach (array_keys($refreshedTables) as $tbl) {
        getExistingColumns($pdo, $tbl, true);
    }
}

function ensureFedaPayTransactionsTable(PDO $pdo): bool {
    static $ready = null;
    if ($ready !== null) {
        return $ready;
    }
    try {
        $pdo->exec('
            CREATE TABLE IF NOT EXISTS "fedapay_transactions" (
                "id" text PRIMARY KEY NOT NULL,
                "tx_id" text DEFAULT \'\',
                "order_id" text NOT NULL,
                "order_kind" text NOT NULL,
                "order_number" text DEFAULT \'\',
                "amount" integer DEFAULT 0,
                "payment_method" text DEFAULT \'\',
                "payment_status" text DEFAULT \'en attente\',
                "created_at" bigint,
                "updated_at" bigint
            )
        ');
        try {
            $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_fedapay_tx_order" ON "fedapay_transactions" USING btree ("order_id", "order_kind")');
            $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_fedapay_tx_txid" ON "fedapay_transactions" USING btree ("tx_id")');
        } catch (Throwable $idxErr) {
            // Non-blocking index creation
        }
        $ready = true;
        return true;
    } catch (Throwable $e) {
        $ready = false;
        return false;
    }
}

function recordFedaPayTx(
    PDO $pdo,
    string $orderId,
    string $orderKind,
    string $orderNumber,
    int $amount,
    string $paymentMethod,
    string $paymentStatus,
    string $txId = ''
): void {
    $nowMs = (int)round(microtime(true) * 1000);
    if (ensureFedaPayTransactionsTable($pdo)) {
        try {
            $sel = $pdo->prepare('SELECT "id", "tx_id", "payment_method" FROM "fedapay_transactions" WHERE "order_id" = :oid AND "order_kind" = :kind LIMIT 1');
            $sel->execute([':oid' => $orderId, ':kind' => $orderKind]);
            $existing = $sel->fetch();
            if ($existing) {
                $finalTxId = $txId !== '' ? $txId : (string)($existing['tx_id'] ?? '');
                $finalMethod = $paymentMethod !== '' ? $paymentMethod : (string)($existing['payment_method'] ?? '');
                $upd = $pdo->prepare('
                    UPDATE "fedapay_transactions"
                    SET "tx_id" = :tx_id, "order_number" = :order_number, "amount" = :amount,
                        "payment_method" = :pm, "payment_status" = :ps, "updated_at" = :updated_at
                    WHERE "id" = :id
                ');
                $upd->execute([
                    ':tx_id' => $finalTxId,
                    ':order_number' => $orderNumber,
                    ':amount' => $amount,
                    ':pm' => $finalMethod,
                    ':ps' => $paymentStatus,
                    ':updated_at' => $nowMs,
                    ':id' => (string)$existing['id'],
                ]);
                return;
            }
            $ins = $pdo->prepare('
                INSERT INTO "fedapay_transactions" (
                    "id", "tx_id", "order_id", "order_kind", "order_number",
                    "amount", "payment_method", "payment_status", "created_at", "updated_at"
                ) VALUES (
                    :id, :tx_id, :order_id, :order_kind, :order_number,
                    :amount, :pm, :ps, :created_at, :updated_at
                )
            ');
            $ins->execute([
                ':id' => makeId('ftx'),
                ':tx_id' => $txId,
                ':order_id' => $orderId,
                ':order_kind' => $orderKind,
                ':order_number' => $orderNumber,
                ':amount' => $amount,
                ':pm' => $paymentMethod,
                ':ps' => $paymentStatus,
                ':created_at' => $nowMs,
                ':updated_at' => $nowMs,
            ]);
            return;
        } catch (Throwable $e) {
            // Fall through to settings fallback
        }
    }

    try {
        $settingId = 'ftx-' . $orderKind . '-' . $orderId;
        $sel = $pdo->prepare('SELECT "id", "value" FROM "settings" WHERE "id" = :id LIMIT 1');
        $sel->execute([':id' => $settingId]);
        $existing = $sel->fetch();
        $prev = $existing ? (json_decode((string)($existing['value'] ?? '{}'), true) ?: []) : [];
        $data = [
            'tx_id' => $txId !== '' ? $txId : (string)($prev['tx_id'] ?? ''),
            'order_id' => $orderId,
            'order_kind' => $orderKind,
            'order_number' => $orderNumber,
            'amount' => $amount,
            'payment_method' => $paymentMethod !== '' ? $paymentMethod : (string)($prev['payment_method'] ?? ''),
            'payment_status' => $paymentStatus,
        ];
        $keyVal = 'fedapay_tx:' . ($data['tx_id'] !== '' ? $data['tx_id'] : $orderId);
        $jsonVal = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($existing) {
            $upd = $pdo->prepare('UPDATE "settings" SET "key" = :k, "value" = :v, "updated_at" = :u WHERE "id" = :id');
            $upd->execute([':k' => $keyVal, ':v' => $jsonVal, ':u' => $nowMs, ':id' => $settingId]);
        } else {
            $ins = $pdo->prepare('INSERT INTO "settings" ("id", "key", "value", "label", "created_at", "updated_at", "deleted") VALUES (:id, :k, :v, :l, :c, :u, false)');
            $ins->execute([':id' => $settingId, ':k' => $keyVal, ':v' => $jsonVal, ':l' => $orderNumber, ':c' => $nowMs, ':u' => $nowMs]);
        }
    } catch (Throwable $ignored) {
        // Non-blocking fallback
    }
}

function findFedaPayTx(PDO $pdo, string $orderId, string $txId, string $requestedKind = ''): ?array {
    if (ensureFedaPayTransactionsTable($pdo)) {
        try {
            if ($orderId !== '') {
                $sql = 'SELECT * FROM "fedapay_transactions" WHERE "order_id" = :oid';
                $params = [':oid' => $orderId];
                if ($requestedKind !== '') {
                    $sql .= ' AND "order_kind" = :kind';
                    $params[':kind'] = $requestedKind;
                }
                $sql .= ' ORDER BY "updated_at" DESC LIMIT 1';
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $row = $stmt->fetch();
                if ($row) {
                    return $row;
                }
            }
            if ($txId !== '') {
                $sql = 'SELECT * FROM "fedapay_transactions" WHERE "tx_id" = :txid';
                $params = [':txid' => $txId];
                if ($requestedKind !== '') {
                    $sql .= ' AND "order_kind" = :kind';
                    $params[':kind'] = $requestedKind;
                }
                $sql .= ' ORDER BY "updated_at" DESC LIMIT 1';
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $row = $stmt->fetch();
                if ($row) {
                    return $row;
                }
            }
        } catch (Throwable $e) {
            // Fall through to settings fallback
        }
    }

    try {
        if ($orderId !== '') {
            $ids = $requestedKind !== ''
                ? ['ftx-' . $requestedKind . '-' . $orderId]
                : ['ftx-custom-' . $orderId, 'ftx-catalog-' . $orderId];
            foreach ($ids as $sid) {
                $stmt = $pdo->prepare('SELECT "value" FROM "settings" WHERE "id" = :id LIMIT 1');
                $stmt->execute([':id' => $sid]);
                $row = $stmt->fetch();
                if ($row && !empty($row['value'])) {
                    $decoded = json_decode((string)$row['value'], true);
                    if (is_array($decoded)) {
                        return $decoded;
                    }
                }
            }
        }
        if ($txId !== '') {
            $stmt = $pdo->prepare('SELECT "value" FROM "settings" WHERE "key" = :k LIMIT 1');
            $stmt->execute([':k' => 'fedapay_tx:' . $txId]);
            $row = $stmt->fetch();
            if ($row && !empty($row['value'])) {
                $decoded = json_decode((string)$row['value'], true);
                if (is_array($decoded)) {
                    return $decoded;
                }
            }
        }
    } catch (Throwable $ignored) {
    }
    return null;
}

function insertFilteredRow(PDO $pdo, string $table, array $values, array $jsonbCols = [], array $boolCols = []): void {
    $existing = getExistingColumns($pdo, $table);
    $cols = [];
    $placeholders = [];
    $binds = [];
    foreach ($values as $col => $val) {
        if (!empty($existing) && !isset($existing[$col])) {
            continue;
        }
        $cols[] = '"' . $col . '"';
        if (in_array($col, $jsonbCols, true)) {
            $placeholders[] = 'CAST(:' . $col . ' AS jsonb)';
        } else {
            $placeholders[] = ':' . $col;
        }
        $binds[$col] = $val;
    }
    $sql = sprintf('INSERT INTO "%s" (%s) VALUES (%s)', $table, implode(', ', $cols), implode(', ', $placeholders));
    $stmt = $pdo->prepare($sql);
    foreach ($binds as $col => $val) {
        if ($val === null) {
            $stmt->bindValue(':' . $col, null, PDO::PARAM_NULL);
        } elseif (in_array($col, $boolCols, true)) {
            $stmt->bindValue(':' . $col, (bool)$val, PDO::PARAM_BOOL);
        } elseif (is_int($val) && $val >= -2147483648 && $val <= 2147483647) {
            $stmt->bindValue(':' . $col, $val, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':' . $col, (string)$val, PDO::PARAM_STR);
        }
    }
    $stmt->execute();
}

function updateFilteredRow(PDO $pdo, string $table, string $id, array $values, array $boolCols = [], array $jsonbCols = []): void {
    $existing = getExistingColumns($pdo, $table);
    $sets = [];
    $binds = [];
    foreach ($values as $col => $val) {
        if ($col === 'id') {
            continue;
        }
        if (!empty($existing) && !isset($existing[$col])) {
            continue;
        }
        if (in_array($col, $jsonbCols, true)) {
            $sets[] = sprintf('"%s" = CAST(:%s AS jsonb)', $col, $col);
        } else {
            $sets[] = sprintf('"%s" = :%s', $col, $col);
        }
        $binds[$col] = $val;
    }
    if (empty($sets)) {
        return;
    }
    $sql = sprintf('UPDATE "%s" SET %s WHERE "id" = :__target_id', $table, implode(', ', $sets));
    $stmt = $pdo->prepare($sql);
    $stmt->bindValue(':__target_id', $id, PDO::PARAM_STR);
    foreach ($binds as $col => $val) {
        if ($val === null) {
            $stmt->bindValue(':' . $col, null, PDO::PARAM_NULL);
        } elseif (in_array($col, $boolCols, true)) {
            $stmt->bindValue(':' . $col, (bool)$val, PDO::PARAM_BOOL);
        } elseif (is_int($val) && $val >= -2147483648 && $val <= 2147483647) {
            $stmt->bindValue(':' . $col, $val, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(':' . $col, (string)$val, PDO::PARAM_STR);
        }
    }
    $stmt->execute();
}

function findOrderByIdOrTx(PDO $pdo, string $orderId, string $txId, string $requestedKind = ''): array {
    $txRec = findFedaPayTx($pdo, $orderId, $txId, $requestedKind);
    $lookupId = $orderId;
    $lookupKind = $requestedKind;
    if ($lookupId === '' && $txRec !== null && !empty($txRec['order_id'])) {
        $lookupId = (string)$txRec['order_id'];
        if ($lookupKind === '' && !empty($txRec['order_kind'])) {
            $lookupKind = (string)$txRec['order_kind'];
        }
    }

    $customCols = getExistingColumns($pdo, 'custom_orders');
    $orderCols = getExistingColumns($pdo, 'orders');

    $fetchFrom = static function (string $table, array $tableCols) use ($pdo, $lookupId, $txId): ?array {
        if ($lookupId !== '') {
            $stmt = $pdo->prepare(sprintf('SELECT * FROM "%s" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1', $table));
            $stmt->execute([':id' => $lookupId]);
            $row = $stmt->fetch();
            if ($row) {
                return $row;
            }
        }
        if ($txId !== '' && isset($tableCols['payment_ref'])) {
            $stmt = $pdo->prepare(sprintf('SELECT * FROM "%s" WHERE "payment_ref" = :ref AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1', $table));
            $stmt->execute([':ref' => $txId]);
            $row = $stmt->fetch();
            if ($row) {
                return $row;
            }
        }
        return null;
    };

    if ($lookupKind === 'custom') {
        $row = $fetchFrom('custom_orders', $customCols);
        if ($row !== null && $txRec === null) {
            $txRec = findFedaPayTx($pdo, (string)$row['id'], $txId, 'custom');
        }
        return ['kind' => 'custom', 'order' => $row, 'tx_rec' => $txRec];
    }

    $row = $fetchFrom('orders', $orderCols);
    if ($row !== null) {
        if ($txRec === null) {
            $txRec = findFedaPayTx($pdo, (string)$row['id'], $txId, 'catalog');
        }
        return ['kind' => 'catalog', 'order' => $row, 'tx_rec' => $txRec];
    }

    if ($lookupKind === '') {
        $row = $fetchFrom('custom_orders', $customCols);
        if ($row !== null) {
            if ($txRec === null) {
                $txRec = findFedaPayTx($pdo, (string)$row['id'], $txId, 'custom');
            }
            return ['kind' => 'custom', 'order' => $row, 'tx_rec' => $txRec];
        }
    }

    return ['kind' => ($lookupKind === 'custom' ? 'custom' : 'catalog'), 'order' => null, 'tx_rec' => $txRec];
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

    $catCols = getExistingColumns($pdo, 'categories');
    $catSelectCols = ['"slug"', '"deleted"'];
    if (isset($catCols['promo_enabled'])) {
        $catSelectCols[] = '"promo_enabled"';
    }
    if (isset($catCols['promo_price'])) {
        $catSelectCols[] = '"promo_price"';
    }
    $catStmt = $pdo->query('SELECT ' . implode(', ', $catSelectCols) . ' FROM "categories" WHERE ("deleted" = false OR "deleted" IS NULL)');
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
        // Chaque produit numérique du catalogue s'achète en un seul exemplaire
        $aggregatedQty[$id] = 1;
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
    $rawTax = 0.0;
    $rawTotal = $taxable;

    return [
        'items' => $items,
        'serialized_items' => $serializedItems,
        'subtotal' => (int)round($rawSubtotal),
        'discount' => (int)round($rawDiscount),
        'tax' => 0,
        'total' => (int)round($rawTotal),
        'coupon_code' => $couponDef !== null ? $normalizedCoupon : '',
    ];
}

function findAlreadyPurchasedProductIds(PDO $pdo, array $emails): array {
    $cleanEmails = [];
    foreach ($emails as $e) {
        $norm = strtolower(trim((string)$e));
        if ($norm !== '' && !isset($cleanEmails[$norm])) {
            $cleanEmails[$norm] = true;
        }
    }
    if (empty($cleanEmails)) {
        return [];
    }

    $purchased = [];
    $stmt = $pdo->prepare(
        'SELECT "items" FROM "orders" WHERE LOWER("customer_email") = LOWER(:email) AND "status" = :status AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1000'
    );
    foreach (array_keys($cleanEmails) as $email) {
        $stmt->execute([':email' => $email, ':status' => 'payée']);
        foreach ($stmt->fetchAll() as $row) {
            $rawItems = $row['items'] ?? null;
            if (is_string($rawItems) && $rawItems !== '') {
                $decoded = json_decode($rawItems, true);
                $rawItems = is_array($decoded) ? $decoded : [];
            }
            if (!is_array($rawItems)) {
                continue;
            }
            foreach ($rawItems as $entry) {
                if (is_string($entry)) {
                    $parsed = json_decode($entry, true);
                    $entry = is_array($parsed) ? $parsed : null;
                }
                if (is_array($entry) && !empty($entry['id']) && is_string($entry['id'])) {
                    $pid = trim($entry['id']);
                    if ($pid !== '') {
                        $purchased[$pid] = true;
                    }
                }
            }
        }
    }
    return $purchased;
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
        $flattenErrors = static function ($node) use (&$flattenErrors): array {
            if (is_array($node)) {
                $out = [];
                foreach ($node as $v) {
                    foreach ($flattenErrors($v) as $s) {
                        $out[] = $s;
                    }
                }
                return $out;
            }
            $s = trim((string)$node);
            return $s !== '' ? [$s] : [];
        };
        $msg = trim((string)($decoded['message'] ?? ''));
        $errParts = !empty($decoded['errors']) ? $flattenErrors($decoded['errors']) : [];
        if (!empty($errParts)) {
            $errText = implode(', ', array_unique($errParts));
            $msg = $msg !== '' ? ($msg . ' — ' . $errText) : $errText;
        }
        if ($msg === '') {
            $msg = 'Erreur API FedaPay (' . $httpCode . ')';
        }
        throw new RuntimeException($msg, $httpCode);
    }

    return $decoded;
}

function createFedaPayTransactionWithFallback(string $secretKey, string $mode, array $txBody): array {
    try {
        return fedaPayRequest('POST', '/transactions', $secretKey, $mode, $txBody);
    } catch (Throwable $err) {
        $code = (int)$err->getCode();
        $hasPhone = isset($txBody['customer']) && is_array($txBody['customer']) && isset($txBody['customer']['phone_number']);
        if ($hasPhone && $code >= 400 && $code < 500 && $code !== 401 && $code !== 403) {
            unset($txBody['customer']['phone_number']);
            return fedaPayRequest('POST', '/transactions', $secretKey, $mode, $txBody);
        }
        throw $err;
    }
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
        try {
            wmSendNewOrderAdminEmail(
                $pdo,
                $orderNum,
                (string)($order['customer_name'] ?? ''),
                (string)($order['customer_email'] ?? ''),
                'catalog',
                $isFree ? 'Gratuit' : $totalFormatted,
                $message
            );
        } catch (Throwable $ignored) {
        }
    } catch (Throwable $e) {
        // Non-blocking notification
    }
}

function applyVerifiedTransactionToOrder(PDO $pdo, array $order, array $tx, string $txId, ?array $txRec = null): array {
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
    $finalRef = $txId !== '' ? $txId : (string)(($order['payment_ref'] ?? '') ?: ($txRec['tx_id'] ?? ''));

    updateFilteredRow($pdo, 'orders', (string)$order['id'], [
        'status' => $nextOrderStatus,
        'payment_ref' => $finalRef,
        'updated_at' => $nowMs,
    ]);
    recordFedaPayTx(
        $pdo,
        (string)$order['id'],
        'catalog',
        (string)($order['order_number'] ?? ''),
        $expectedTotal,
        (string)($order['payment_method'] ?? ($txRec['payment_method'] ?? 'FedaPay')),
        $nextOrderStatus,
        $finalRef
    );

    if ($nextOrderStatus === 'payée' && !$wasPaid) {
        notifyAdminOrderPaid($pdo, $order, false);
        try {
            $mergedOrder = array_merge($order, ['status' => $nextOrderStatus, 'payment_ref' => $finalRef]);
            wmSendCatalogOrderConfirmationEmail($pdo, $mergedOrder, false);
        } catch (Throwable $ignored) {
        }
    }

    return [
        'tx_status' => $txStatus,
        'order_status' => $nextOrderStatus,
        'amount_mismatch' => $amountMismatch,
    ];
}

function notifyAdminCustomOrderPaid(PDO $pdo, array $order, ?array $txRec = null): void {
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
        $pm = (string)(($order['payment_method'] ?? '') ?: ($txRec['payment_method'] ?? '') ?: 'FedaPay');
        $message = sprintf(
            '%s (%s) — %s (%d p.) · %s payé via %s.',
            (string)$order['customer_name'],
            (string)$order['customer_email'],
            (string)$order['doc_type'],
            (int)($order['pages'] ?? 0),
            $totalFormatted,
            $pm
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
        try {
            wmSendNewOrderAdminEmail(
                $pdo,
                $orderNum,
                (string)($order['customer_name'] ?? ''),
                (string)($order['customer_email'] ?? ''),
                'custom',
                $totalFormatted,
                $message
            );
        } catch (Throwable $ignored) {
        }
    } catch (Throwable $e) {
        // Non-blocking notification
    }
}

function applyVerifiedTransactionToCustomOrder(PDO $pdo, array $order, array $tx, string $txId, ?array $txRec = null): array {
    $txStatus = strtolower((string)($tx['status'] ?? ''));
    $txAmount = isset($tx['amount']) ? (float)$tx['amount'] : 0.0;
    $expectedTotal = max(0, (int)($order['estimated_price'] ?? 0));
    $amountMismatch = $expectedTotal > 0 && $txAmount < $expectedTotal;

    $prevPaymentStatus = (string)(($order['payment_status'] ?? '') ?: ($txRec['payment_status'] ?? ''));
    $wasPaid = ($prevPaymentStatus === 'payée');
    $nextPaymentStatus = $prevPaymentStatus !== '' ? $prevPaymentStatus : 'en attente';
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
    $finalRef = $txId !== '' ? $txId : (string)(($order['payment_ref'] ?? '') ?: ($txRec['tx_id'] ?? ''));
    $pm = (string)(($order['payment_method'] ?? '') ?: ($txRec['payment_method'] ?? '') ?: 'FedaPay');

    $rawHistory = $order['status_history'] ?? '[]';
    $history = is_array($rawHistory) ? $rawHistory : (json_decode((string)$rawHistory, true) ?: []);
    if (!is_array($history)) {
        $history = [];
    }
    $historyChanged = false;
    if ($nextPaymentStatus === 'payée' && !$wasPaid) {
        $history[] = ['status' => 'paiement confirmé', 'at' => $nowMs, 'by' => 'fedapay'];
        $historyChanged = true;
    }
    if ($nextCustomStatus !== (string)($order['status'] ?? '')) {
        $history[] = ['status' => $nextCustomStatus, 'at' => $nowMs, 'by' => 'fedapay'];
        $historyChanged = true;
    }

    $updatePayload = [
        'status' => $nextCustomStatus,
        'payment_status' => $nextPaymentStatus,
        'payment_ref' => $finalRef,
        'updated_at' => $nowMs,
    ];
    $jsonbUpdateCols = [];
    if ($historyChanged) {
        $updatePayload['status_history'] = json_encode($history, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]';
        $jsonbUpdateCols[] = 'status_history';
    }

    updateFilteredRow($pdo, 'custom_orders', (string)$order['id'], $updatePayload, [], $jsonbUpdateCols);
    recordFedaPayTx(
        $pdo,
        (string)$order['id'],
        'custom',
        (string)($order['order_number'] ?? ''),
        $expectedTotal,
        $pm,
        $nextPaymentStatus,
        $finalRef
    );

    if ($nextPaymentStatus === 'payée' && !$wasPaid) {
        notifyAdminCustomOrderPaid($pdo, $order, $txRec);
        try {
            $mergedCustom = array_merge($order, ['status' => $nextCustomStatus, 'payment_status' => $nextPaymentStatus, 'payment_ref' => $finalRef]);
            wmSendCustomOrderConfirmationEmail($pdo, $mergedCustom);
        } catch (Throwable $ignored) {
        }
    }

    return [
        'tx_status' => $txStatus,
        'order_status' => $nextPaymentStatus,
        'custom_status' => $nextCustomStatus,
        'amount_mismatch' => $amountMismatch,
    ];
}

function evalQuestionnaireConditionPhp(array $condition, array $answers): bool {
    $fieldId = trim((string)($condition['fieldId'] ?? ''));
    if ($fieldId === '') {
        return true;
    }
    $raw = $answers[$fieldId] ?? null;
    $op = trim((string)($condition['operator'] ?? 'equals'));

    $norm = static function ($v): string {
        return mb_strtolower(trim((string)$v), 'UTF-8');
    };

    if ($op === 'truthy') {
        if (is_array($raw)) {
            if (array_key_exists('status', $raw)) {
                return trim((string)$raw['status']) !== '';
            }
            return count($raw) > 0;
        }
        if (is_bool($raw)) {
            return $raw;
        }
        $s = $norm($raw);
        return $s !== '' && $s !== 'non' && $s !== 'false' && $s !== 'non applicable';
    }

    $condVal = $condition['value'] ?? null;
    $targets = [];
    if (is_array($condVal)) {
        foreach ($condVal as $cv) {
            $n = $norm($cv);
            if ($n !== '') {
                $targets[] = $n;
            }
        }
    } elseif ($condVal !== null) {
        $n = $norm($condVal);
        if ($n !== '') {
            $targets[] = $n;
        }
    }

    if (is_array($raw) && !array_key_exists('status', $raw)) {
        $selected = array_map($norm, $raw);
        $hasAny = false;
        foreach ($targets as $t) {
            if (in_array($t, $selected, true)) {
                $hasAny = true;
                break;
            }
        }
        return $op === 'not_equals' ? !$hasAny : $hasAny;
    }

    if (is_bool($raw)) {
        $current = $raw ? 'oui' : 'non';
    } elseif (is_array($raw) && array_key_exists('status', $raw)) {
        $current = $norm($raw['status']);
    } else {
        $current = $norm($raw);
    }

    if ($op === 'not_equals') {
        return $current !== '' && !in_array($current, $targets, true);
    }

    return in_array($current, $targets, true);
}

function getDefaultDocTypePricingAndFlagsPhp(string $docTypeId): array {
    $noPageIds = ['dt-cv', 'dt-lm', 'dt-devis', 'dt-attestation', 'dt-ppt'];
    $defaultRulesMap = [
        'dt-expose' => [
            ['id' => 'rule-expose-ppt', 'active' => true, 'addAmount' => 8000, 'condition' => ['fieldId' => 'souhaite_ppt', 'operator' => 'equals', 'value' => 'Oui']],
        ],
        'dt-memoire' => [
            ['id' => 'rule-mem-analyse', 'active' => true, 'addAmount' => 15000, 'condition' => ['fieldId' => 'type_accompagnement', 'operator' => 'equals', 'value' => 'Analyse des données']],
        ],
        'dt-cv' => [
            ['id' => 'rule-cv-refonte', 'active' => true, 'addAmount' => 3000, 'condition' => ['fieldId' => 'prestation_cv', 'operator' => 'equals', 'value' => 'Refonte complète']],
            ['id' => 'rule-cv-traduction', 'active' => true, 'addAmount' => 3000, 'condition' => ['fieldId' => 'prestation_cv', 'operator' => 'equals', 'value' => 'Traduction du CV']],
        ],
        'dt-bp' => [
            ['id' => 'rule-bp-complet', 'active' => true, 'addAmount' => 25000, 'condition' => ['fieldId' => 'bp_niveau_accompagnement', 'operator' => 'equals', 'value' => "J'ai seulement une idée"]],
            ['id' => 'rule-bp-financement', 'active' => true, 'addAmount' => 15000, 'condition' => ['fieldId' => 'bp_niveau_document', 'operator' => 'includes_any', 'value' => ['Business plan avec prévisions financières détaillées', 'Business plan destiné à une demande de financement', 'Business plan destiné à un investisseur']]],
        ],
        'dt-projet' => [
            ['id' => 'rule-projet-cadre-logique', 'active' => true, 'addAmount' => 20000, 'condition' => ['fieldId' => 'proj_niveau_document', 'operator' => 'includes_any', 'value' => ['Projet destiné à un bailleur de fonds', 'Projet de développement avec cadre logique et budget détaillé']]],
            ['id' => 'rule-projet-idee-seule', 'active' => true, 'addAmount' => 20000, 'condition' => ['fieldId' => 'proj_niveau_accompagnement', 'operator' => 'equals', 'value' => "J'ai seulement une idée et je souhaite être accompagné depuis le début"]],
        ],
        'dt-relecture' => [
            ['id' => 'rule-rel-reformulation', 'active' => true, 'addAmount' => 5000, 'condition' => ['fieldId' => 'rel_types_correction', 'operator' => 'includes_any', 'value' => ['Reformulation', 'Correction complète']]],
        ],
    ];
    return [
        'showPageCount' => !in_array($docTypeId, $noPageIds, true),
        'showSubjectField' => true,
        'pricingRules' => $defaultRulesMap[$docTypeId] ?? [],
    ];
}

function loadDocTypeConfigPhp(PDO $pdo, string $docTypeId): array {
    $defaultCatalog = [
        'Analyse statistique' => 15000,
        'Présentation PowerPoint' => 8000,
        'Rapport anti-plagiat' => 5000,
        'Mise en page premium' => 7000,
    ];
    $defaults = getDefaultDocTypePricingAndFlagsPhp($docTypeId);
    $res = [
        'extras' => $defaultCatalog,
        'showPageCount' => $defaults['showPageCount'],
        'showSubjectField' => $defaults['showSubjectField'],
        'indicativeQuote' => false,
        'pricingRules' => $defaults['pricingRules'],
    ];

    // 1. Prefer dedicated SQL table doc_type_configs when present
    try {
        $dtcStmt = $pdo->prepare('SELECT "show_page_count", "show_subject_field", "indicative_quote", "pricing_rules", "extras" FROM "doc_type_configs" WHERE "doc_type_id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $dtcStmt->execute([':id' => $docTypeId]);
        $dtcRow = $dtcStmt->fetch();
        if ($dtcRow) {
            if (array_key_exists('show_page_count', $dtcRow) && $dtcRow['show_page_count'] !== null) {
                $v = $dtcRow['show_page_count'];
                $res['showPageCount'] = ($v === true || $v === 't' || $v === 'true' || $v === 1 || $v === '1');
            }
            if (array_key_exists('show_subject_field', $dtcRow) && $dtcRow['show_subject_field'] !== null) {
                $v = $dtcRow['show_subject_field'];
                $res['showSubjectField'] = ($v === true || $v === 't' || $v === 'true' || $v === 1 || $v === '1');
            }
            if (array_key_exists('indicative_quote', $dtcRow) && $dtcRow['indicative_quote'] !== null) {
                $v = $dtcRow['indicative_quote'];
                $res['indicativeQuote'] = ($v === true || $v === 't' || $v === 'true' || $v === 1 || $v === '1');
            }
            $rulesVal = is_array($dtcRow['pricing_rules'] ?? null)
                ? $dtcRow['pricing_rules']
                : json_decode((string)($dtcRow['pricing_rules'] ?? '[]'), true);
            if (is_array($rulesVal)) {
                $res['pricingRules'] = $rulesVal;
            }
            $extrasVal = is_array($dtcRow['extras'] ?? null)
                ? $dtcRow['extras']
                : json_decode((string)($dtcRow['extras'] ?? '[]'), true);
            if (is_array($extrasVal)) {
                $customCatalog = [];
                foreach ($extrasVal as $ex) {
                    if (!is_array($ex)) {
                        continue;
                    }
                    $lbl = trim((string)($ex['label'] ?? ''));
                    if ($lbl === '') {
                        continue;
                    }
                    $customCatalog[$lbl] = max(0, (int)round((float)($ex['price'] ?? 0)));
                }
                $res['extras'] = $customCatalog;
            }
            return $res;
        }
    } catch (Throwable $ignored) {
        // Fallback to settings['sur_mesure_doc_configs'] if table not created yet
    }

    // 2. Fallback to legacy settings JSON map
    try {
        $stmt = $pdo->prepare('SELECT "value" FROM "settings" WHERE "key" = :key AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
        $stmt->execute([':key' => 'sur_mesure_doc_configs']);
        $row = $stmt->fetch();
        if (!$row || !isset($row['value']) || trim((string)$row['value']) === '') {
            return $res;
        }
        $decoded = json_decode((string)$row['value'], true);
        if (!is_array($decoded) || !isset($decoded[$docTypeId]) || !is_array($decoded[$docTypeId])) {
            return $res;
        }
        $docCfg = $decoded[$docTypeId];
        if (array_key_exists('showPageCount', $docCfg) && is_bool($docCfg['showPageCount'])) {
            $res['showPageCount'] = $docCfg['showPageCount'];
        }
        if (array_key_exists('showSubjectField', $docCfg) && is_bool($docCfg['showSubjectField'])) {
            $res['showSubjectField'] = $docCfg['showSubjectField'];
        }
        if (array_key_exists('indicativeQuote', $docCfg) && is_bool($docCfg['indicativeQuote'])) {
            $res['indicativeQuote'] = $docCfg['indicativeQuote'];
        }
        if (array_key_exists('pricingRules', $docCfg) && is_array($docCfg['pricingRules'])) {
            $res['pricingRules'] = $docCfg['pricingRules'];
        }
        if (array_key_exists('extras', $docCfg) && is_array($docCfg['extras'])) {
            $customCatalog = [];
            foreach ($docCfg['extras'] as $ex) {
                if (!is_array($ex)) {
                    continue;
                }
                $lbl = trim((string)($ex['label'] ?? ''));
                if ($lbl === '') {
                    continue;
                }
                $price = max(0, (int)round((float)($ex['price'] ?? 0)));
                $customCatalog[$lbl] = $price;
            }
            $res['extras'] = $customCatalog;
        }
        return $res;
    } catch (Throwable $e) {
        return $res;
    }
}

function computeCustomQuote(PDO $pdo, array $docType, int $pages, array $deadline, array $extras, array $answers = [], ?array $docConfig = null): array {
    $cfg = $docConfig ?? loadDocTypeConfigPhp($pdo, (string)($docType['id'] ?? ''));
    $effectivePages = !empty($cfg['showPageCount']) ? $pages : 0;

    $base = max(0, (int)($docType['fixed_price'] ?? 0));
    $threshold = (int)($docType['page_threshold'] ?? 0);
    $extraPageFee = (int)($docType['extra_page_fee'] ?? 0);
    $pagesFee = ($threshold > 0 && $effectivePages > $threshold) ? (($effectivePages - $threshold) * $extraPageFee) : 0;
    $pct = (int)($deadline['fee_percent'] ?? 0);
    $fixed = (int)($deadline['fee_fixed'] ?? 0);
    $deadlineFee = (int)round(($base + $pagesFee) * ($pct / 100.0)) + $fixed;

    $extrasCatalog = $cfg['extras'];
    $extrasFee = 0;
    $seen = [];
    $validExtras = [];
    foreach ($extras as $label) {
        $lbl = trim((string)$label);
        if ($lbl !== '' && isset($extrasCatalog[$lbl]) && !isset($seen[$lbl])) {
            $seen[$lbl] = true;
            $extrasFee += $extrasCatalog[$lbl];
            $validExtras[] = $lbl;
        }
    }

    $rulesFee = 0;
    $appliedRules = [];
    foreach ($cfg['pricingRules'] as $rule) {
        if (!is_array($rule)) {
            continue;
        }
        if (array_key_exists('active', $rule) && $rule['active'] === false) {
            continue;
        }
        $addAmount = max(0, (int)round((float)($rule['addAmount'] ?? 0)));
        $cond = is_array($rule['condition'] ?? null) ? $rule['condition'] : [];
        if ($addAmount > 0 && !empty($cond) && evalQuestionnaireConditionPhp($cond, $answers)) {
            $rulesFee += $addAmount;
            $appliedRules[] = [
                'id' => (string)($rule['id'] ?? ''),
                'label' => (string)($rule['label'] ?? ''),
                'amount' => $addAmount,
            ];
        }
    }

    return [
        'total' => (int)(round(($base + $pagesFee + $deadlineFee + $extrasFee + $rulesFee) / 500.0) * 500),
        'valid_extras' => $validExtras,
        'applied_rules' => $appliedRules,
    ];
}

$action = isset($_GET['__action']) ? trim((string)$_GET['__action']) : '';
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($action === 'config' && $method === 'GET') {
    $secretKey = getFedaPaySecretKey();
    $mismatch = detectFedaPayEnvMismatch($secretKey);
    $payload = [
        'configured' => $secretKey !== '' && $mismatch === null,
        'mode' => resolveFedaPayMode($secretKey),
    ];
    if ($mismatch !== null) {
        $payload['code'] = 'FEDAPAY_ENV_MISMATCH';
        $payload['warning'] = $mismatch;
    }
    sendJson(200, $payload);
}

try {
    $pdo = getPdo();
    ensureOrderPaymentColumns($pdo);
    ensureFedaPayTransactionsTable($pdo);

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

        $emailsToCheck = [$customerEmail];
        try {
            $authUser = wmResolveAuthenticatedUser($pdo);
            if ($authUser !== null && !empty($authUser['user']['email'])) {
                $emailsToCheck[] = (string)$authUser['user']['email'];
            }
        } catch (Throwable $ignored) {
        }
        $purchasedSet = findAlreadyPurchasedProductIds($pdo, $emailsToCheck);
        $alreadyOwned = [];
        $alreadyOwnedIds = [];
        foreach ($quote['items'] as $qItem) {
            $qId = (string)($qItem['id'] ?? '');
            if ($qId !== '' && isset($purchasedSet[$qId])) {
                $alreadyOwned[] = '« ' . (string)($qItem['title'] ?? 'Document') . ' »';
                $alreadyOwnedIds[] = $qId;
            }
        }
        if (!empty($alreadyOwnedIds)) {
            $titlesList = implode(', ', $alreadyOwned);
            sendJson(409, [
                'code' => 'ALREADY_PURCHASED',
                'product_ids' => $alreadyOwnedIds,
                'error' => count($alreadyOwnedIds) === 1
                    ? "Vous avez déjà acheté le document {$titlesList}. Vous pouvez le télécharger directement depuis votre espace client."
                    : "Vous avez déjà acheté ces documents : {$titlesList}. Vous pouvez les télécharger directement depuis votre espace client.",
            ]);
        }

        $orderNumber = sprintf('WM-%s-%d', date('Y'), random_int(1000, 9999));
        $nowMs = (int)round(microtime(true) * 1000);
        $orderId = makeId('orders');

        if ($quote['total'] <= 0) {
            $freeRef = 'FREE-' . $orderNumber;
            insertFilteredRow($pdo, 'orders', [
                'id' => $orderId,
                'order_number' => $orderNumber,
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'customer_phone' => $customerPhone,
                'items' => json_encode($quote['serialized_items'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'subtotal' => $quote['subtotal'],
                'discount' => $quote['discount'],
                'tax' => $quote['tax'],
                'total' => 0,
                'coupon_code' => $quote['coupon_code'],
                'payment_method' => 'Gratuit',
                'payment_ref' => $freeRef,
                'status' => 'payée',
                'created_at' => $nowMs,
                'updated_at' => $nowMs,
                'deleted' => false,
            ], ['items'], ['deleted']);
            recordFedaPayTx($pdo, $orderId, 'catalog', $orderNumber, 0, 'Gratuit', 'payée', $freeRef);
            $freeOrderEmailPayload = [
                'id' => $orderId,
                'order_number' => $orderNumber,
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'items' => $quote['serialized_items'],
                'total' => 0,
                'status' => 'payée',
                'payment_method' => 'Gratuit',
            ];
            notifyAdminOrderPaid($pdo, $freeOrderEmailPayload, true);
            try {
                wmSendCatalogOrderConfirmationEmail($pdo, $freeOrderEmailPayload, true);
            } catch (Throwable $ignored) {
            }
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
        $envMismatch = detectFedaPayEnvMismatch($secretKey);
        if ($envMismatch !== null) {
            sendJson(503, [
                'code' => 'FEDAPAY_ENV_MISMATCH',
                'error' => $envMismatch,
            ]);
        }

        $mode = resolveFedaPayMode($secretKey);
        $allowedMethods = ['Mobile Money', 'Fedapay', 'FedaPay', 'Carte bancaire'];
        $paymentMethod = in_array($paymentMethodRaw, $allowedMethods, true) ? $paymentMethodRaw : 'FedaPay';

        insertFilteredRow($pdo, 'orders', [
            'id' => $orderId,
            'order_number' => $orderNumber,
            'customer_name' => $customerName,
            'customer_email' => $customerEmail,
            'customer_phone' => $customerPhone,
            'items' => json_encode($quote['serialized_items'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'subtotal' => $quote['subtotal'],
            'discount' => $quote['discount'],
            'tax' => $quote['tax'],
            'total' => $quote['total'],
            'coupon_code' => $quote['coupon_code'],
            'payment_method' => $paymentMethod,
            'payment_ref' => '',
            'status' => 'en attente',
            'created_at' => $nowMs,
            'updated_at' => $nowMs,
            'deleted' => false,
        ], ['items'], ['deleted']);
        recordFedaPayTx($pdo, $orderId, 'catalog', $orderNumber, $quote['total'], $paymentMethod, 'en attente', '');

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
            $txResp = createFedaPayTransactionWithFallback($secretKey, $mode, [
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

            $nowUpdate = (int)round(microtime(true) * 1000);
            updateFilteredRow($pdo, 'orders', $orderId, [
                'payment_ref' => $txId,
                'updated_at' => $nowUpdate,
            ]);
            recordFedaPayTx($pdo, $orderId, 'catalog', $orderNumber, $quote['total'], $paymentMethod, 'en attente', $txId);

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
            $nowErr = (int)round(microtime(true) * 1000);
            updateFilteredRow($pdo, 'orders', $orderId, [
                'status' => 'annulée',
                'updated_at' => $nowErr,
            ]);
            recordFedaPayTx($pdo, $orderId, 'catalog', $orderNumber, $quote['total'], $paymentMethod, 'annulée', '');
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
        $city = substr(trim((string)($body['city'] ?? '')), 0, 120);
        $preferredContact = substr(trim((string)($body['preferred_contact'] ?? '')), 0, 60);
        $docTypeId = trim((string)($body['doc_type_id'] ?? ''));
        $deadlineId = trim((string)($body['deadline_id'] ?? ''));
        $subject = substr(trim((string)($body['subject'] ?? '')), 0, 300);
        $level = substr(trim((string)($body['level'] ?? 'Licence')), 0, 80);
        $language = substr(trim((string)($body['language'] ?? 'Français')), 0, 40);
        $format = substr(trim((string)($body['format'] ?? 'PDF + Word')), 0, 80);
        $instructions = substr(trim((string)($body['instructions'] ?? '')), 0, 65000);
        $answers = (isset($body['answers']) && is_array($body['answers'])) ? $body['answers'] : [];
        $sectionsSnapshot = (isset($body['sections_snapshot']) && is_array($body['sections_snapshot'])) ? $body['sections_snapshot'] : [];
        $referenceFiles = [];
        if (!empty($body['reference_files']) && is_array($body['reference_files'])) {
            foreach (array_slice($body['reference_files'], 0, 10) as $rf) {
                if (!is_array($rf)) {
                    continue;
                }
                $fData = trim((string)($rf['file_data'] ?? ''));
                if (!preg_match('/^\/uploads\/orders\/files\/[a-zA-Z0-9._-]+$/', $fData)) {
                    continue;
                }
                $fName = substr(trim((string)($rf['file_name'] ?? 'document')), 0, 180) ?: 'document';
                $fExt = substr(preg_replace('/[^a-z0-9]/', '', strtolower((string)($rf['file_ext'] ?? ''))) ?? '', 0, 10);
                $fSize = max(0, min(20 * 1024 * 1024, (int)round((float)($rf['file_size'] ?? 0))));
                $referenceFiles[] = [
                    'file_data' => $fData,
                    'file_name' => $fName,
                    'file_ext' => $fExt,
                    'file_size' => $fSize,
                ];
            }
        }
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
        $envMismatch = detectFedaPayEnvMismatch($secretKey);
        if ($envMismatch !== null) {
            sendJson(503, [
                'code' => 'FEDAPAY_ENV_MISMATCH',
                'error' => $envMismatch,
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
            $existingTx = findFedaPayTx($pdo, $existingOrderId, '', 'custom');
            $prevPaymentStatus = (string)(($order['payment_status'] ?? '') ?: ($existingTx['payment_status'] ?? ''));
            if ($prevPaymentStatus === 'payée') {
                sendJson(400, ['error' => 'Cette commande sur mesure a déjà été payée.']);
            }
            $totalAmount = max(0, (int)($order['estimated_price'] ?? 0));
            if ($totalAmount <= 0) {
                sendJson(400, ['error' => 'Montant de commande sur mesure invalide.']);
            }
            updateFilteredRow($pdo, 'custom_orders', (string)$order['id'], [
                'payment_method' => $paymentMethod,
                'payment_status' => 'en attente',
                'status' => 'en attente de paiement',
                'updated_at' => $nowMs,
            ]);
            recordFedaPayTx(
                $pdo,
                (string)$order['id'],
                'custom',
                (string)($order['order_number'] ?? ''),
                $totalAmount,
                $paymentMethod,
                'en attente',
                ''
            );
        } else {
            if ($customerName === '' || $customerEmail === '' || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL) || $phone === '') {
                sendJson(400, ['error' => 'Veuillez renseigner votre nom, email et téléphone.']);
            }
            if ($instructions === '' || $docTypeId === '') {
                sendJson(400, ['error' => 'Veuillez compléter les informations du document sur mesure.']);
            }

            $dtStmt = $pdo->prepare('SELECT * FROM "doc_types" WHERE "id" = :id AND "active" = true AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
            $dtStmt->execute([':id' => $docTypeId]);
            $docType = $dtStmt->fetch() ?: null;
            if ($docType === null) {
                sendJson(400, ['error' => 'Type de document invalide.']);
            }

            $docConfig = loadDocTypeConfigPhp($pdo, (string)$docType['id']);
            $finalSubject = $subject !== '' ? $subject : (empty($docConfig['showSubjectField']) ? (string)$docType['name'] : '');
            if ($finalSubject === '') {
                sendJson(400, ['error' => 'Veuillez renseigner le sujet ou l’intitulé du document.']);
            }

            $canonicalDeadlines = [
                'dl-express' => ['id' => 'dl-express', 'label' => 'Express', 'fee_percent' => 30, 'fee_fixed' => 0],
                'dl-standard' => ['id' => 'dl-standard', 'label' => 'Standard', 'fee_percent' => 0, 'fee_fixed' => 0],
                'dl-prolonge' => ['id' => 'dl-prolonge', 'label' => 'Prolongé', 'fee_percent' => 0, 'fee_fixed' => 0],
            ];
            $deadline = null;
            if ($deadlineId !== '') {
                $dlStmt = $pdo->prepare('SELECT * FROM "deadlines" WHERE "id" = :id AND "active" = true AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $dlStmt->execute([':id' => $deadlineId]);
                $deadline = $dlStmt->fetch() ?: null;
                if ($deadline === null && isset($canonicalDeadlines[$deadlineId])) {
                    $deadline = $canonicalDeadlines[$deadlineId];
                }
            }
            if ($deadline === null) {
                $dlStmt = $pdo->prepare('SELECT * FROM "deadlines" WHERE "id" = :id AND "active" = true AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1');
                $dlStmt->execute([':id' => 'dl-standard']);
                $deadline = $dlStmt->fetch() ?: $canonicalDeadlines['dl-standard'];
            }

            $dlIdLower = strtolower(trim((string)($deadline['id'] ?? '')));
            $dlLabelLower = strtolower(trim((string)($deadline['label'] ?? '')));
            $tierKey = null;
            if ($dlIdLower === 'dl-express' || preg_match('/express|prioritaire|urgent/i', $dlLabelLower)) {
                $tierKey = 'express';
            } elseif ($dlIdLower === 'dl-prolonge' || preg_match('/prolong/i', $dlLabelLower)) {
                $tierKey = 'prolonge';
            } elseif ($dlIdLower === 'dl-standard' || preg_match('/standard|habituel|normal/i', $dlLabelLower)) {
                $tierKey = 'standard';
            }
            $defaultDelaysByDoc = [
                'dt-expose' => ['1–2 jours', '3–4 jours', '5–7 jours'],
                'dt-expose-livre' => ['1–2 jours', '3–4 jours', '5–7 jours'],
                'dt-mini-memoire' => ['2–3 jours', '4–7 jours', '8–12 jours'],
                'dt-memoire' => ['5–7 jours', '10–15 jours', '16–25 jours'],
                'dt-these' => ['10–15 jours', '20–30 jours', '31–45 jours'],
                'dt-rapport' => ['2–3 jours', '4–6 jours', '7–10 jours'],
                'dt-bp' => ['3–5 jours', '6–10 jours', '11–15 jours'],
                'dt-cv' => ['1 jour', '2 jours', '3 jours'],
                'dt-lm' => ['1 jour', '2 jours', '3 jours'],
                'dt-contrat' => ['2–3 jours', '4–6 jours', '7–10 jours'],
                'dt-ppt' => ['1–2 jours', '3–4 jours', '5–7 jours'],
                'dt-etude-marche' => ['3–5 jours', '6–10 jours', '11–15 jours'],
                'dt-projet' => ['3–5 jours', '6–10 jours', '11–15 jours'],
                'dt-devis' => ['Quelques heures–1 jour', '1–2 jours', '3 jours'],
                'dt-attestation' => ['Quelques heures–1 jour', '1–2 jours', '3 jours'],
                'dt-relecture' => ['1–2 jours', '3–5 jours', '6–10 jours'],
                'dt-mise-en-forme' => ['1–2 jours', '2–4 jours', '5–7 jours'],
            ];
            $rangeStr = '';
            if ($tierKey !== null) {
                $col = 'delay_' . $tierKey;
                $rangeStr = trim((string)($docType[$col] ?? ''));
                if ($rangeStr === '' && isset($defaultDelaysByDoc[(string)$docType['id']])) {
                    $idx = $tierKey === 'express' ? 0 : ($tierKey === 'standard' ? 1 : 2);
                    $rangeStr = $defaultDelaysByDoc[(string)$docType['id']][$idx];
                }
            }
            $baseDeadlineLabel = trim((string)($deadline['label'] ?? 'Standard')) ?: 'Standard';
            $formattedDeadlineLabel = $rangeStr !== '' ? ($baseDeadlineLabel . ' (' . $rangeStr . ')') : $baseDeadlineLabel;

            $minPages = max(1, (int)($docType['min_pages'] ?? 1));
            $maxPages = max($minPages, (int)($docType['max_pages'] ?? 150));
            $reqPages = isset($body['pages']) && is_numeric($body['pages']) ? (int)round((float)$body['pages']) : $minPages;
            $clampedPages = !empty($docConfig['showPageCount'])
                ? max($minPages, min($maxPages, $reqPages))
                : $minPages;

            $quoteRes = computeCustomQuote($pdo, $docType, $clampedPages, $deadline, $extras, $answers, $docConfig);
            $totalAmount = (int)$quoteRes['total'];
            $validExtras = $quoteRes['valid_extras'];
            $appliedRules = $quoteRes['applied_rules'] ?? [];
            if ($totalAmount <= 0) {
                sendJson(400, ['error' => 'Montant de commande sur mesure invalide.']);
            }

            $orderId = makeId('custom_orders');
            $orderNumber = sprintf('WM-SM-%s-%d', date('Y'), random_int(1000, 9999));
            $initialHistory = [['status' => 'en attente de paiement', 'at' => $nowMs, 'by' => $customerEmail]];
            insertFilteredRow($pdo, 'custom_orders', [
                'id' => $orderId,
                'order_number' => $orderNumber,
                'customer_name' => $customerName,
                'customer_email' => $customerEmail,
                'phone' => $phone,
                'doc_type_id' => (string)$docType['id'],
                'doc_type' => (string)$docType['name'],
                'subject' => $finalSubject,
                'level' => $level,
                'language' => $language,
                'pages' => $clampedPages,
                'deadline_id' => (string)($deadline['id'] ?? $deadlineId),
                'deadline' => $formattedDeadlineLabel,
                'format' => $format,
                'options' => json_encode($validExtras, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'instructions' => $instructions,
                'city' => $city,
                'preferred_contact' => $preferredContact,
                'indicative_quote' => !empty($docConfig['indicativeQuote']),
                'answers' => json_encode($answers, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
                'sections_snapshot' => json_encode($sectionsSnapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]',
                'applied_rules' => json_encode($appliedRules, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]',
                'status_history' => json_encode($initialHistory, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]',
                'estimated_price' => $totalAmount,
                'status' => 'en attente de paiement',
                'payment_status' => 'en attente',
                'payment_method' => $paymentMethod,
                'payment_ref' => '',
                'assigned_to' => '',
                'created_at' => $nowMs,
                'updated_at' => $nowMs,
                'deleted' => false,
            ], ['options', 'answers', 'sections_snapshot', 'applied_rules', 'status_history'], ['indicative_quote', 'deleted']);

            foreach ($referenceFiles as $rf) {
                try {
                    insertFilteredRow($pdo, 'order_files', [
                        'id' => makeId('order_files'),
                        'order_id' => $orderId,
                        'order_kind' => 'custom_ref',
                        'file_name' => $rf['file_name'],
                        'file_ext' => $rf['file_ext'],
                        'file_size' => $rf['file_size'],
                        'file_data' => $rf['file_data'],
                        'version' => 1,
                        'is_current' => true,
                        'downloads_used' => 0,
                        'uploaded_by' => $customerEmail,
                        'uploaded_at' => $nowMs,
                        'updated_at' => $nowMs,
                        'deleted' => false,
                    ], [], ['is_current', 'deleted']);
                } catch (Throwable $rfErr) {
                    // Non-blocking attachment record fallback (instructions metadata already preserves URLs)
                }
            }

            recordFedaPayTx($pdo, $orderId, 'custom', $orderNumber, $totalAmount, $paymentMethod, 'en attente', '');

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
            $txResp = createFedaPayTransactionWithFallback($secretKey, $mode, [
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

            $nowUpdate = (int)round(microtime(true) * 1000);
            updateFilteredRow($pdo, 'custom_orders', (string)$order['id'], [
                'payment_ref' => $txId,
                'updated_at' => $nowUpdate,
            ]);
            recordFedaPayTx(
                $pdo,
                (string)$order['id'],
                'custom',
                (string)($order['order_number'] ?? ''),
                $totalAmount,
                $paymentMethod,
                'en attente',
                $txId
            );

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
            $nowErr = (int)round(microtime(true) * 1000);
            updateFilteredRow($pdo, 'custom_orders', (string)$order['id'], [
                'status' => 'annulée',
                'payment_status' => 'annulée',
                'updated_at' => $nowErr,
            ]);
            recordFedaPayTx(
                $pdo,
                (string)$order['id'],
                'custom',
                (string)($order['order_number'] ?? ''),
                $totalAmount,
                $paymentMethod,
                'annulée',
                ''
            );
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

        $lookup = findOrderByIdOrTx($pdo, $orderId, $requestedTxId, $requestedKind);
        $targetKind = $lookup['kind'];
        $order = $lookup['order'];
        $txRec = $lookup['tx_rec'];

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

        $storedRef = trim((string)(($order['payment_ref'] ?? '') ?: ($txRec['tx_id'] ?? '')));
        $txId = trim((string)($storedRef !== '' ? $storedRef : $requestedTxId));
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
        $envMismatch = detectFedaPayEnvMismatch($secretKey);
        if ($envMismatch !== null) {
            sendJson(503, [
                'code' => 'FEDAPAY_ENV_MISMATCH',
                'error' => $envMismatch,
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
        if ($storedRef === '' && $metaOrderId === '') {
            sendJson(403, ['error' => 'Référence de transaction non vérifiable pour cette commande.']);
        }

        if ($targetKind === 'custom') {
            $applied = applyVerifiedTransactionToCustomOrder($pdo, $order, $txObj, $txId, $txRec);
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

        $applied = applyVerifiedTransactionToOrder($pdo, $order, $txObj, $txId, $txRec);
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
        $lookup = findOrderByIdOrTx($pdo, $resolvedOrderId, $txId, $metaKind === 'custom' ? 'custom' : '');
        $targetKind = $lookup['kind'];
        $order = $lookup['order'];
        $txRec = $lookup['tx_rec'];

        if ($order === null) {
            sendJson(200, ['received' => true, 'matched' => false]);
        }

        $ref = $txId !== '' ? $txId : (string)(($order['payment_ref'] ?? '') ?: ($txRec['tx_id'] ?? ''));
        if ($targetKind === 'custom') {
            applyVerifiedTransactionToCustomOrder($pdo, $order, $verifiedTx, $ref, $txRec);
        } else {
            applyVerifiedTransactionToOrder($pdo, $order, $verifiedTx, $ref, $txRec);
        }
        sendJson(200, ['received' => true, 'matched' => true, 'order_kind' => $targetKind]);
    }

    sendJson(404, ['error' => 'Action FedaPay inconnue.']);
} catch (Throwable $e) {
    error_log('[fedapay.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur lors du traitement FedaPay.']);
}
