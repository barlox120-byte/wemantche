<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Vary: Accept-Encoding');
if (
    extension_loaded('zlib') &&
    !headers_sent() &&
    isset($_SERVER['HTTP_ACCEPT_ENCODING']) &&
    stripos((string)$_SERVER['HTTP_ACCEPT_ENCODING'], 'gzip') !== false
) {
    ob_start('ob_gzhandler');
}

/**
 * Charge les variables d'environnement depuis .env (sans dépendance externe).
 */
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

function sendJson(int $status, $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Définition stricte des 17 tables et de leurs colonnes + types PostgreSQL.
 * Empêche toute injection de nom de table ou de colonne.
 */
function getSchema(): array {
    return [
        'products' => [
            'id' => 'text', 'title' => 'text', 'short_description' => 'text', 'description' => 'text',
            'category' => 'text', 'subcategory' => 'text', 'type' => 'text', 'price' => 'int',
            'promo_price' => 'int', 'is_free' => 'bool', 'image_url' => 'text', 'image_thumb' => 'text',
            'gallery' => 'jsonb', 'advantages' => 'jsonb', 'extra_info' => 'text', 'formats' => 'jsonb',
            'format' => 'text', 'author' => 'text', 'pages' => 'int', 'level' => 'text',
            'school_class' => 'text', 'language' => 'text', 'rating' => 'float', 'reviews_count' => 'int',
            'downloads' => 'int', 'icon' => 'text', 'color' => 'text', 'tags' => 'jsonb',
            'featured' => 'bool', 'status' => 'text', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'categories' => [
            'id' => 'text', 'name' => 'text', 'slug' => 'text', 'group' => 'text', 'icon' => 'text',
            'description' => 'text', 'color' => 'text', 'promo_enabled' => 'bool', 'promo_price' => 'int',
            'active' => 'bool', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'doc_types' => [
            'id' => 'text', 'name' => 'text', 'icon' => 'text', 'fixed_price' => 'int',
            'page_threshold' => 'int', 'extra_page_fee' => 'int', 'min_pages' => 'int',
            'max_pages' => 'int', 'delay_express' => 'text', 'delay_standard' => 'text',
            'delay_prolonge' => 'text', 'sort_order' => 'int', 'active' => 'bool',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'doc_type_configs' => [
            'id' => 'text', 'doc_type_id' => 'text', 'doc_type_name' => 'text', 'schema_version' => 'int',
            'description' => 'text', 'indicative_quote' => 'bool', 'show_subject_field' => 'bool',
            'subject_label' => 'text', 'subject_placeholder' => 'text', 'show_page_count' => 'bool',
            'file_suggestions' => 'jsonb', 'levels' => 'jsonb', 'languages' => 'jsonb', 'formats' => 'jsonb',
            'details' => 'jsonb', 'sections' => 'jsonb', 'extras' => 'jsonb', 'pricing_rules' => 'jsonb',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'deadlines' => [
            'id' => 'text', 'label' => 'text', 'badge' => 'text', 'description' => 'text',
            'icon' => 'text', 'fee_percent' => 'int', 'fee_fixed' => 'int', 'sort_order' => 'int',
            'active' => 'bool', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'orders' => [
            'id' => 'text', 'order_number' => 'text', 'customer_name' => 'text', 'customer_email' => 'text',
            'customer_phone' => 'text', 'items' => 'jsonb', 'subtotal' => 'int', 'discount' => 'int', 'tax' => 'int',
            'total' => 'int', 'coupon_code' => 'text', 'payment_method' => 'text', 'payment_ref' => 'text', 'status' => 'text',
            'assigned_writer_id' => 'text', 'assigned_to' => 'text',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'custom_orders' => [
            'id' => 'text', 'order_number' => 'text', 'customer_name' => 'text', 'customer_email' => 'text',
            'phone' => 'text', 'doc_type_id' => 'text', 'doc_type' => 'text', 'subject' => 'text', 'level' => 'text',
            'language' => 'text', 'pages' => 'int', 'deadline_id' => 'text', 'deadline' => 'text', 'format' => 'text',
            'options' => 'jsonb', 'instructions' => 'text', 'city' => 'text', 'preferred_contact' => 'text',
            'indicative_quote' => 'bool', 'answers' => 'jsonb', 'sections_snapshot' => 'jsonb',
            'applied_rules' => 'jsonb', 'status_history' => 'jsonb',
            'estimated_price' => 'int', 'status' => 'text',
            'payment_status' => 'text', 'payment_method' => 'text', 'payment_ref' => 'text',
            'assigned_writer_id' => 'text', 'assigned_to' => 'text', 'max_downloads' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'order_files' => [
            'id' => 'text', 'order_id' => 'text', 'order_kind' => 'text', 'file_name' => 'text',
            'file_ext' => 'text', 'file_size' => 'int', 'file_data' => 'text', 'version' => 'int',
            'is_current' => 'bool', 'downloads_used' => 'int', 'uploaded_by' => 'text', 'uploaded_at' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'product_files' => [
            'id' => 'text', 'product_id' => 'text', 'title' => 'text', 'description' => 'text',
            'file_name' => 'text', 'file_ext' => 'text', 'file_size' => 'int', 'file_data' => 'text',
            'cover_image' => 'text', 'sort_order' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'reviews' => [
            'id' => 'text', 'product_id' => 'text', 'author' => 'text', 'rating' => 'float',
            'comment' => 'text', 'approved' => 'bool',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'testimonials' => [
            'id' => 'text', 'name' => 'text', 'role' => 'text', 'message' => 'text',
            'rating' => 'float', 'photo' => 'text', 'date_ts' => 'int', 'sort_order' => 'int',
            'visible' => 'bool', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'blog_posts' => [
            'id' => 'text', 'title' => 'text', 'slug' => 'text', 'excerpt' => 'text',
            'content' => 'text', 'category' => 'text', 'tags' => 'jsonb', 'author' => 'text',
            'icon' => 'text', 'color' => 'text', 'image_url' => 'text', 'gallery' => 'jsonb',
            'seo_title' => 'text', 'seo_description' => 'text', 'published' => 'bool', 'is_draft' => 'bool',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'messages' => [
            'id' => 'text', 'name' => 'text', 'email' => 'text', 'subject' => 'text',
            'message' => 'text', 'status' => 'text',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'message_replies' => [
            'id' => 'text', 'message_id' => 'text', 'sender' => 'text', 'sender_name' => 'text',
            'body' => 'text', 'created_ts' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'users' => [
            'id' => 'text', 'name' => 'text', 'first_name' => 'text', 'email' => 'text',
            'phone' => 'text', 'photo' => 'text', 'country' => 'text', 'city' => 'text',
            'password_hash' => 'text', 'role' => 'text', 'status' => 'text', 'reset_code' => 'text',
            'must_reset' => 'bool', 'last_login_ts' => 'int', 'downloads_count' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'notifications' => [
            'id' => 'text', 'user_email' => 'text', 'title' => 'text', 'message' => 'text',
            'link' => 'text', 'read' => 'bool', 'created_ts' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'admin_logs' => [
            'id' => 'text', 'admin_email' => 'text', 'action' => 'text', 'target' => 'text',
            'details' => 'text', 'created_ts' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'settings' => [
            'id' => 'text', 'key' => 'text', 'value' => 'text', 'label' => 'text',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'site_visits' => [
            'id' => 'text', 'session_id' => 'text', 'visitor_id' => 'text', 'path' => 'text',
            'page_title' => 'text', 'referrer' => 'text', 'country' => 'text', 'country_code' => 'text',
            'region' => 'text', 'city' => 'text', 'device_type' => 'text', 'browser' => 'text',
            'os' => 'text', 'language' => 'text', 'screen' => 'text', 'user_email' => 'text',
            'visited_ts' => 'int', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'email_campaigns' => [
            'id' => 'text', 'subject' => 'text', 'preheader' => 'text', 'heading' => 'text',
            'banner_url' => 'text', 'campaign_type' => 'text', 'audience' => 'text', 'recipient_emails' => 'jsonb',
            'body_html' => 'text', 'body_text' => 'text', 'cta_label' => 'text', 'cta_url' => 'text',
            'recipients_count' => 'int', 'sent_count' => 'int', 'failed_count' => 'int',
            'status' => 'text', 'sent_by' => 'text', 'sent_at' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'email_logs' => [
            'id' => 'text', 'campaign_id' => 'text', 'recipient_email' => 'text', 'recipient_name' => 'text',
            'template' => 'text', 'subject' => 'text', 'status' => 'text', 'error_message' => 'text',
            'sent_at' => 'int', 'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
        'newsletter_subscribers' => [
            'id' => 'text', 'email' => 'text', 'name' => 'text', 'source' => 'text',
            'status' => 'text', 'subscribed_at' => 'int',
            'created_at' => 'int', 'updated_at' => 'int', 'deleted' => 'bool',
        ],
    ];
}

function getPdo(): PDO {
    if (!extension_loaded('pdo_pgsql')) {
        throw new RuntimeException('Extension PHP pdo_pgsql non activée.', 1001);
    }

    $host = getenv('PGHOST') ?: '127.0.0.1';
    $port = getenv('PGPORT') ?: '5432';
    $dbname = getenv('PGDATABASE') ?: '';
    $user = getenv('PGUSER') ?: '';
    $password = getenv('PGPASSWORD') ?: '';
    $sslRaw = strtolower(trim((string)(getenv('PGSSL') ?: 'false')));

    if ($dbname === '' || $user === '') {
        throw new RuntimeException('Configuration .env PostgreSQL manquante sur le serveur.', 1002);
    }

    $dsn = sprintf('pgsql:host=%s;port=%s;dbname=%s', $host, $port, $dbname);
    if ($sslRaw === 'true' || $sslRaw === 'require' || $sslRaw === '1') {
        $dsn .= ';sslmode=require';
    }

    try {
        return new PDO($dsn, $user, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_PERSISTENT => true,
        ]);
    } catch (PDOException $e) {
        error_log('[tables.php] Connection failed: ' . $e->getMessage());
        throw new RuntimeException('Impossible de joindre PostgreSQL avec les paramètres actuels.', 1003, $e);
    }
}

function normalizeOutRow(array $row, array $colTypes): array {
    foreach ($colTypes as $col => $type) {
        if (!array_key_exists($col, $row) || $row[$col] === null) {
            continue;
        }
        $val = $row[$col];
        if ($type === 'jsonb') {
            if (is_string($val)) {
                $decoded = json_decode($val, true);
                $row[$col] = is_array($decoded) ? $decoded : [];
            }
        } elseif ($type === 'bool') {
            $row[$col] = ($val === true || $val === 't' || $val === 'true' || $val === 1 || $val === '1');
        } elseif ($type === 'int') {
            $row[$col] = is_numeric($val) ? (int)$val : 0;
        } elseif ($type === 'float') {
            $row[$col] = is_numeric($val) ? (float)$val : 0.0;
        }
    }
    return $row;
}

function encodeInValue(string $type, $val) {
    if ($val === null) {
        return null;
    }
    if ($type === 'jsonb') {
        $encoded = json_encode(is_array($val) ? $val : [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return $encoded === false ? '[]' : $encoded;
    }
    if ($type === 'bool') {
        return filter_var($val, FILTER_VALIDATE_BOOLEAN);
    }
    if ($type === 'int') {
        return is_numeric($val) ? (int)$val : 0;
    }
    if ($type === 'float') {
        return is_numeric($val) ? (string)(float)$val : '0';
    }
    return (string)$val;
}

function bindTypedParams(PDOStatement $stmt, array $typedParams): void {
    foreach ($typedParams as $paramName => $entry) {
        [$val, $type] = $entry;
        if ($val === null) {
            $stmt->bindValue($paramName, null, PDO::PARAM_NULL);
        } elseif ($type === 'bool') {
            $stmt->bindValue($paramName, (bool)$val, PDO::PARAM_BOOL);
        } elseif ($type === 'int' && is_int($val) && $val >= -2147483648 && $val <= 2147483647) {
            $stmt->bindValue($paramName, $val, PDO::PARAM_INT);
        } else {
            $stmt->bindValue($paramName, (string)$val, PDO::PARAM_STR);
        }
    }
}

function ensureSiteVisitsTable(PDO $pdo): void {
    $pdo->exec('
        CREATE TABLE IF NOT EXISTS "site_visits" (
            "id" text PRIMARY KEY NOT NULL,
            "session_id" text NOT NULL,
            "visitor_id" text DEFAULT \'\',
            "path" text NOT NULL,
            "page_title" text DEFAULT \'\',
            "referrer" text DEFAULT \'direct\',
            "country" text DEFAULT \'\',
            "country_code" text DEFAULT \'\',
            "region" text DEFAULT \'\',
            "city" text DEFAULT \'\',
            "device_type" text DEFAULT \'Ordinateur\',
            "browser" text DEFAULT \'Autre\',
            "os" text DEFAULT \'Autre\',
            "language" text DEFAULT \'fr\',
            "screen" text DEFAULT \'\',
            "user_email" text DEFAULT \'\',
            "visited_ts" bigint NOT NULL,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )
    ');
    $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_site_visits_ts" ON "site_visits" USING btree ("visited_ts")');
    $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_site_visits_country" ON "site_visits" USING btree ("country_code")');
    $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_site_visits_path" ON "site_visits" USING btree ("path")');
}

function ensureDocTypeConfigsTable(PDO $pdo): void {
    $pdo->exec('
        CREATE TABLE IF NOT EXISTS "doc_type_configs" (
            "id" text PRIMARY KEY NOT NULL,
            "doc_type_id" text NOT NULL,
            "doc_type_name" text DEFAULT \'\',
            "schema_version" integer DEFAULT 2 NOT NULL,
            "description" text DEFAULT \'\',
            "indicative_quote" boolean DEFAULT false NOT NULL,
            "show_subject_field" boolean DEFAULT true NOT NULL,
            "subject_label" text DEFAULT \'\',
            "subject_placeholder" text DEFAULT \'\',
            "show_page_count" boolean DEFAULT true NOT NULL,
            "file_suggestions" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "levels" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "languages" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "formats" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "details" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "sections" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "extras" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "pricing_rules" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )
    ');
    $pdo->exec('CREATE INDEX IF NOT EXISTS "idx_doc_type_configs_doc_type" ON "doc_type_configs" USING btree ("doc_type_id")');
}

function ensureEmailTables(PDO $pdo): void {
    $statements = [
        'CREATE TABLE IF NOT EXISTS "email_campaigns" (
            "id" text PRIMARY KEY NOT NULL,
            "subject" text NOT NULL,
            "preheader" text DEFAULT \'\',
            "heading" text DEFAULT \'\',
            "banner_url" text DEFAULT \'\',
            "campaign_type" text DEFAULT \'marketing\',
            "audience" text DEFAULT \'all_clients\' NOT NULL,
            "recipient_emails" jsonb DEFAULT \'[]\'::jsonb NOT NULL,
            "body_html" text DEFAULT \'\' NOT NULL,
            "body_text" text DEFAULT \'\',
            "cta_label" text DEFAULT \'\',
            "cta_url" text DEFAULT \'\',
            "recipients_count" integer DEFAULT 0 NOT NULL,
            "sent_count" integer DEFAULT 0 NOT NULL,
            "failed_count" integer DEFAULT 0 NOT NULL,
            "status" text DEFAULT \'brouillon\' NOT NULL,
            "sent_by" text DEFAULT \'\',
            "sent_at" bigint,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE INDEX IF NOT EXISTS "idx_email_campaigns_sent_at" ON "email_campaigns" USING btree ("sent_at")',
        'CREATE TABLE IF NOT EXISTS "email_logs" (
            "id" text PRIMARY KEY NOT NULL,
            "campaign_id" text DEFAULT \'\',
            "recipient_email" text NOT NULL,
            "recipient_name" text DEFAULT \'\',
            "template" text DEFAULT \'custom\' NOT NULL,
            "subject" text NOT NULL,
            "status" text DEFAULT \'envoyé\' NOT NULL,
            "error_message" text DEFAULT \'\',
            "sent_at" bigint NOT NULL,
            "created_at" bigint,
            "updated_at" bigint,
            "deleted" boolean DEFAULT false
        )',
        'CREATE INDEX IF NOT EXISTS "idx_email_logs_recipient" ON "email_logs" USING btree ("recipient_email")',
        'CREATE INDEX IF NOT EXISTS "idx_email_logs_campaign" ON "email_logs" USING btree ("campaign_id")',
        'CREATE INDEX IF NOT EXISTS "idx_email_logs_sent_at" ON "email_logs" USING btree ("sent_at")',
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
    ];
    foreach ($statements as $sql) {
        try {
            $pdo->exec($sql);
        } catch (Throwable $ignored) {
            // Ignore SQLSTATE 42501 when PGUSER is not the table owner
        }
    }
    getExistingDbColumns($pdo, 'email_campaigns', true);
}

function getExistingDbColumns(PDO $pdo, string $table, bool $refresh = false): array {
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
        // Fallback: empty map
    }
    $cache[$table] = $cols;
    return $cols;
}

function tryAddMissingColumns(PDO $pdo, string $table): void {
    $statements = [];
    if ($table === 'categories') {
        $statements = [
            'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_enabled" boolean DEFAULT false',
            'ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "promo_price" integer DEFAULT 0',
        ];
    } elseif ($table === 'doc_types') {
        $statements = [
            'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_express" text DEFAULT \'\'',
            'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_standard" text DEFAULT \'\'',
            'ALTER TABLE "doc_types" ADD COLUMN IF NOT EXISTS "delay_prolonge" text DEFAULT \'\'',
        ];
    } elseif ($table === 'deadlines') {
        $statements = [
            'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "badge" text DEFAULT \'\'',
            'ALTER TABLE "deadlines" ADD COLUMN IF NOT EXISTS "description" text DEFAULT \'\'',
        ];
    } elseif ($table === 'orders') {
        $statements = [
            'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_phone" text DEFAULT \'\'',
            'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'',
            'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "assigned_writer_id" text DEFAULT \'\'',
            'ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "assigned_to" text DEFAULT \'\'',
        ];
    } elseif ($table === 'custom_orders') {
        $statements = [
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "doc_type_id" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "deadline_id" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "city" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "preferred_contact" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "indicative_quote" boolean DEFAULT false',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "answers" jsonb DEFAULT \'{}\'::jsonb NOT NULL',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "sections_snapshot" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "applied_rules" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "status_history" jsonb DEFAULT \'[]\'::jsonb NOT NULL',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_status" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "payment_ref" text DEFAULT \'\'',
            'ALTER TABLE "custom_orders" ADD COLUMN IF NOT EXISTS "assigned_writer_id" text DEFAULT \'\'',
        ];
    }
    foreach ($statements as $sql) {
        try {
            $pdo->exec($sql);
        } catch (Throwable $ignored) {
            // Ignore SQLSTATE 42501 when PGUSER is not the table owner
        }
    }
    if (!empty($statements)) {
        getExistingDbColumns($pdo, $table, true);
    }
}

function enrichOrderRowsWithFedaPay(PDO $pdo, string $table, array $rows): array {
    if (empty($rows) || ($table !== 'orders' && $table !== 'custom_orders')) {
        return $rows;
    }
    $first = $rows[0];
    $needsCustomEnrich = ($table === 'custom_orders') && (!array_key_exists('payment_status', $first) || !array_key_exists('payment_ref', $first));
    $needsCatalogEnrich = ($table === 'orders') && !array_key_exists('payment_ref', $first);
    if (!$needsCustomEnrich && !$needsCatalogEnrich) {
        return $rows;
    }

    $orderKind = ($table === 'custom_orders') ? 'custom' : 'catalog';
    $byOrderId = [];
    try {
        $stmt = $pdo->prepare('SELECT "order_id", "tx_id", "payment_method", "payment_status" FROM "fedapay_transactions" WHERE "order_kind" = :kind');
        $stmt->execute([':kind' => $orderKind]);
        foreach ($stmt->fetchAll() as $txRow) {
            if (!empty($txRow['order_id'])) {
                $byOrderId[(string)$txRow['order_id']] = $txRow;
            }
        }
    } catch (Throwable $e) {
        // fedapay_transactions may not exist yet; ignore cleanly
    }

    if (empty($byOrderId)) {
        return $rows;
    }

    foreach ($rows as &$row) {
        $id = (string)($row['id'] ?? '');
        if ($id === '' || !isset($byOrderId[$id])) {
            continue;
        }
        $tx = $byOrderId[$id];
        if (!array_key_exists('payment_ref', $row) && !empty($tx['tx_id'])) {
            $row['payment_ref'] = (string)$tx['tx_id'];
        }
        if ($table === 'custom_orders') {
            if (!array_key_exists('payment_status', $row) && !empty($tx['payment_status'])) {
                $row['payment_status'] = (string)$tx['payment_status'];
            }
            if (!array_key_exists('payment_method', $row) && !empty($tx['payment_method'])) {
                $row['payment_method'] = (string)$tx['payment_method'];
            }
        }
    }
    unset($row);
    return $rows;
}

function executeWithCategorySchemaRetry(PDO $pdo, string $table, callable $op, ?callable $fallbackOp = null) {
    try {
        return $op();
    } catch (PDOException $e) {
        $sqlState = (string)$e->getCode();
        if (($table === 'categories' || $table === 'orders' || $table === 'custom_orders') && $sqlState === '42703') {
            tryAddMissingColumns($pdo, $table);
            try {
                return $op();
            } catch (PDOException $retryErr) {
                if ((string)$retryErr->getCode() === '42703' && $fallbackOp !== null) {
                    $existing = getExistingDbColumns($pdo, $table, true);
                    if (!empty($existing)) {
                        return $fallbackOp($existing);
                    }
                }
                throw $retryErr;
            }
        }
        if ($table === 'site_visits' && ($sqlState === '42P01' || $sqlState === '42703')) {
            ensureSiteVisitsTable($pdo);
            return $op();
        }
        if ($table === 'doc_type_configs' && ($sqlState === '42P01' || $sqlState === '42703')) {
            ensureDocTypeConfigsTable($pdo);
            return $op();
        }
        if (($table === 'email_campaigns' || $table === 'email_logs' || $table === 'newsletter_subscribers') && ($sqlState === '42P01' || $sqlState === '42703')) {
            ensureEmailTables($pdo);
            try {
                return $op();
            } catch (PDOException $retryErr) {
                if ((string)$retryErr->getCode() === '42703' && $fallbackOp !== null) {
                    $existing = getExistingDbColumns($pdo, $table, true);
                    if (!empty($existing)) {
                        return $fallbackOp($existing);
                    }
                }
                throw $retryErr;
            }
        }
        throw $e;
    }
}

function makeId(string $table): string {
    $prefix = preg_replace('/[^a-z]/', '', substr($table, 0, 4)) ?: 'rec';
    $ts = base_convert((string)(int)round(microtime(true) * 1000), 10, 36);
    $rand = substr(bin2hex(random_bytes(4)), 0, 5);
    return $prefix . '-' . $ts . '-' . $rand;
}

$schema = getSchema();
$table = isset($_GET['__table']) ? trim((string)$_GET['__table']) : '';
$id = isset($_GET['__id']) ? trim((string)$_GET['__id']) : '';

if ($table === '' || !isset($schema[$table])) {
    sendJson(400, ['error' => 'Table invalide']);
}

$colTypes = $schema[$table];
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $pdo = getPdo();
    if (in_array($table, ['admin_logs', 'email_campaigns', 'email_logs', 'newsletter_subscribers'], true)) {
        require_once __DIR__ . '/mailer_lib.php';
        $auth = wmResolveAuthenticatedUser($pdo);
        if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
            sendJson(403, ['error' => 'Accès réservé aux administrateurs.']);
        }
    }
    $nowMs = (int)round(microtime(true) * 1000);

    if ($method === 'GET') {
        if ($id !== '') {
            $stmt = $pdo->prepare(sprintf(
                'SELECT * FROM "%s" WHERE "id" = :id AND ("deleted" = false OR "deleted" IS NULL) LIMIT 1',
                $table
            ));
            $stmt->execute([':id' => $id]);
            $row = $stmt->fetch();
            if (!$row) {
                sendJson(404, ['error' => 'Introuvable']);
            }
            $enriched = enrichOrderRowsWithFedaPay($pdo, $table, [$row]);
            $out = normalizeOutRow($enriched[0], $colTypes);
            if ($table === 'users') {
                unset($out['password_hash'], $out['reset_code']);
            }
            sendJson(200, $out);
        }

        $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
        $limit = max(1, min(2000, $limit));

        $omitSet = [];
        if ($table === 'users') {
            $omitSet['password_hash'] = true;
            $omitSet['reset_code'] = true;
        }
        if (isset($_GET['omit']) && is_string($_GET['omit']) && $_GET['omit'] !== '') {
            foreach (explode(',', $_GET['omit']) as $rawOmit) {
                $colName = trim($rawOmit);
                if ($colName !== '' && $colName !== 'id' && isset($colTypes[$colName])) {
                    $omitSet[$colName] = true;
                }
            }
        }

        $selectExpr = '*';
        $activeColTypes = $colTypes;
        if (!empty($omitSet)) {
            $selectedCols = [];
            $activeColTypes = [];
            foreach ($colTypes as $col => $type) {
                if (!isset($omitSet[$col])) {
                    $selectedCols[] = '"' . $col . '"';
                    $activeColTypes[$col] = $type;
                }
            }
            if (!empty($selectedCols)) {
                $selectExpr = implode(', ', $selectedCols);
            }
        }

        $whereParts = ['("deleted" = false OR "deleted" IS NULL)'];
        $filterParams = [];
        $emailCols = ['email' => true, 'customer_email' => true, 'user_email' => true, 'admin_email' => true];
        foreach ($_GET as $paramKey => $paramVal) {
            if (
                $paramKey === '__table' ||
                $paramKey === '__id' ||
                $paramKey === 'limit' ||
                $paramKey === 'omit' ||
                $paramKey === 'deleted'
            ) {
                continue;
            }
            if (!isset($colTypes[$paramKey]) || !is_string($paramVal) || $paramVal === '') {
                continue;
            }
            $placeholder = ':f_' . $paramKey;
            $type = $colTypes[$paramKey];
            if (isset($emailCols[$paramKey])) {
                $whereParts[] = sprintf('LOWER("%s") = LOWER(%s)', $paramKey, $placeholder);
                $filterParams[$placeholder] = [$paramVal, 'text'];
            } else {
                $whereParts[] = sprintf('"%s" = %s', $paramKey, $placeholder);
                $filterParams[$placeholder] = [encodeInValue($type, $paramVal), $type];
            }
        }

        $orderClause = $table === 'site_visits' ? ' ORDER BY "visited_ts" DESC' : '';
        $sql = sprintf(
            'SELECT %s FROM "%s" WHERE %s%s LIMIT %d',
            $selectExpr,
            $table,
            implode(' AND ', $whereParts),
            $orderClause,
            $limit
        );
        $rows = executeWithCategorySchemaRetry(
            $pdo,
            $table,
            function () use ($pdo, $sql, $filterParams) {
                $stmt = $pdo->prepare($sql);
                bindTypedParams($stmt, $filterParams);
                $stmt->execute();
                return $stmt->fetchAll();
            },
            function (array $existingCols) use ($pdo, $table, $colTypes, $omitSet, $limit, $orderClause, $emailCols) {
                $fbSelectExpr = '*';
                if (!empty($omitSet)) {
                    $fbCols = [];
                    foreach ($colTypes as $col => $type) {
                        if (!isset($omitSet[$col]) && isset($existingCols[$col])) {
                            $fbCols[] = '"' . $col . '"';
                        }
                    }
                    if (!empty($fbCols)) {
                        $fbSelectExpr = implode(', ', $fbCols);
                    }
                }
                $fbWhereParts = ['("deleted" = false OR "deleted" IS NULL)'];
                $fbFilterParams = [];
                foreach ($_GET as $paramKey => $paramVal) {
                    if (
                        $paramKey === '__table' ||
                        $paramKey === '__id' ||
                        $paramKey === 'limit' ||
                        $paramKey === 'omit' ||
                        $paramKey === 'deleted'
                    ) {
                        continue;
                    }
                    if (!isset($colTypes[$paramKey]) || !isset($existingCols[$paramKey]) || !is_string($paramVal) || $paramVal === '') {
                        continue;
                    }
                    $placeholder = ':f_' . $paramKey;
                    $type = $colTypes[$paramKey];
                    if (isset($emailCols[$paramKey])) {
                        $fbWhereParts[] = sprintf('LOWER("%s") = LOWER(%s)', $paramKey, $placeholder);
                        $fbFilterParams[$placeholder] = [$paramVal, 'text'];
                    } else {
                        $fbWhereParts[] = sprintf('"%s" = %s', $paramKey, $placeholder);
                        $fbFilterParams[$placeholder] = [encodeInValue($type, $paramVal), $type];
                    }
                }
                $fbSql = sprintf(
                    'SELECT %s FROM "%s" WHERE %s%s LIMIT %d',
                    $fbSelectExpr,
                    $table,
                    implode(' AND ', $fbWhereParts),
                    $orderClause,
                    $limit
                );
                $stmt = $pdo->prepare($fbSql);
                bindTypedParams($stmt, $fbFilterParams);
                $stmt->execute();
                return $stmt->fetchAll();
            }
        );
        $rows = enrichOrderRowsWithFedaPay($pdo, $table, $rows);
        $normalized = array_map(function ($r) use ($activeColTypes) {
            return normalizeOutRow($r, $activeColTypes);
        }, $rows);
        sendJson(200, ['data' => $normalized, 'total' => count($normalized)]);
    }

    if ($method === 'POST') {
        if ($table === 'users') {
            require_once __DIR__ . '/mailer_lib.php';
            $auth = wmResolveAuthenticatedUser($pdo);
            if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
                sendJson(403, ['error' => 'Création directe de compte réservée aux administrateurs.']);
            }
        }
        $rawBody = file_get_contents('php://input');
        $payload = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : [];
        if (!is_array($payload)) {
            sendJson(400, ['error' => 'Corps JSON invalide']);
        }

        $payload['id'] = !empty($payload['id']) ? (string)$payload['id'] : makeId($table);
        $payload['created_at'] = !empty($payload['created_at']) ? $payload['created_at'] : $nowMs;
        $payload['updated_at'] = $nowMs;
        $payload['deleted'] = false;

        $buildInsert = static function (?array $allowedCols) use ($table, $colTypes, $payload): array {
            $cols = [];
            $placeholders = [];
            $params = [];
            foreach ($colTypes as $col => $type) {
                if ($allowedCols !== null && !isset($allowedCols[$col])) {
                    continue;
                }
                if (array_key_exists($col, $payload) && $payload[$col] !== null) {
                    $cols[] = '"' . $col . '"';
                    $placeholders[] = ($type === 'jsonb') ? ('CAST(:' . $col . ' AS jsonb)') : (':' . $col);
                    $params[':' . $col] = [encodeInValue($type, $payload[$col]), $type];
                }
            }
            $sql = sprintf(
                'INSERT INTO "%s" (%s) VALUES (%s) RETURNING *',
                $table,
                implode(', ', $cols),
                implode(', ', $placeholders)
            );
            return [$sql, $params];
        };

        [$sql, $params] = $buildInsert(null);
        $created = executeWithCategorySchemaRetry(
            $pdo,
            $table,
            function () use ($pdo, $sql, $params) {
                $stmt = $pdo->prepare($sql);
                bindTypedParams($stmt, $params);
                $stmt->execute();
                return $stmt->fetch();
            },
            function (array $existingCols) use ($pdo, $buildInsert) {
                [$fbSql, $fbParams] = $buildInsert($existingCols);
                $stmt = $pdo->prepare($fbSql);
                bindTypedParams($stmt, $fbParams);
                $stmt->execute();
                return $stmt->fetch();
            }
        );
        $out = $created ? normalizeOutRow($created, $colTypes) : [];
        if ($table === 'users' && is_array($out)) {
            unset($out['password_hash'], $out['reset_code']);
        }
        sendJson(201, $out);
    }

    if ($method === 'PATCH' || $method === 'PUT') {
        if ($id === '') {
            sendJson(400, ['error' => 'Identifiant requis']);
        }
        $rawBody = file_get_contents('php://input');
        $payload = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : [];
        if (!is_array($payload)) {
            sendJson(400, ['error' => 'Corps JSON invalide']);
        }
        unset($payload['id']);
        if ($table === 'users') {
            require_once __DIR__ . '/mailer_lib.php';
            $auth = wmResolveAuthenticatedUser($pdo);
            if ($auth === null) {
                sendJson(401, ['error' => 'Authentification requise.']);
            }
            $isAdmin = in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true);
            if (!$isAdmin) {
                if ((string)($auth['user']['id'] ?? '') !== $id) {
                    sendJson(403, ['error' => 'Modification non autorisée.']);
                }
                $selfAllowed = ['name', 'first_name', 'phone', 'photo', 'country', 'city', 'downloads_count'];
                $filteredPayload = [];
                foreach ($payload as $pk => $pv) {
                    if (in_array((string)$pk, $selfAllowed, true)) {
                        $filteredPayload[$pk] = $pv;
                    }
                }
                if (empty($filteredPayload)) {
                    sendJson(403, ['error' => 'Aucun champ autorisé à modifier.']);
                }
                $payload = $filteredPayload;
            }
        }
        $payload['updated_at'] = $nowMs;

        $buildUpdate = static function (?array $allowedCols) use ($table, $id, $colTypes, $payload): array {
            $sets = [];
            $params = [':__target_id' => [$id, 'text']];
            foreach ($colTypes as $col => $type) {
                if ($col === 'id') {
                    continue;
                }
                if ($allowedCols !== null && !isset($allowedCols[$col])) {
                    continue;
                }
                if (array_key_exists($col, $payload)) {
                    $sets[] = ($type === 'jsonb')
                        ? sprintf('"%s" = CAST(:%s AS jsonb)', $col, $col)
                        : sprintf('"%s" = :%s', $col, $col);
                    $params[':' . $col] = [encodeInValue($type, $payload[$col]), $type];
                }
            }
            if (empty($sets)) {
                return ['', []];
            }
            $sql = sprintf(
                'UPDATE "%s" SET %s WHERE "id" = :__target_id RETURNING *',
                $table,
                implode(', ', $sets)
            );
            return [$sql, $params];
        };

        [$sql, $params] = $buildUpdate(null);
        if ($sql === '') {
            sendJson(400, ['error' => 'Aucune donnée à mettre à jour']);
        }
        $updated = executeWithCategorySchemaRetry(
            $pdo,
            $table,
            function () use ($pdo, $sql, $params) {
                $stmt = $pdo->prepare($sql);
                bindTypedParams($stmt, $params);
                $stmt->execute();
                return $stmt->fetch();
            },
            function (array $existingCols) use ($pdo, $buildUpdate) {
                [$fbSql, $fbParams] = $buildUpdate($existingCols);
                if ($fbSql === '') {
                    sendJson(400, ['error' => 'Aucune donnée à mettre à jour']);
                }
                $stmt = $pdo->prepare($fbSql);
                bindTypedParams($stmt, $fbParams);
                $stmt->execute();
                return $stmt->fetch();
            }
        );
        if (!$updated) {
            sendJson(404, ['error' => 'Introuvable']);
        }
        $out = normalizeOutRow($updated, $colTypes);
        if ($table === 'users' && is_array($out)) {
            unset($out['password_hash'], $out['reset_code']);
        }
        sendJson(200, $out);
    }

    if ($method === 'DELETE') {
        if ($id === '') {
            sendJson(400, ['error' => 'Identifiant requis']);
        }
        $protectedDeleteTables = [
            'products', 'categories', 'doc_types', 'doc_type_configs', 'deadlines',
            'orders', 'custom_orders', 'order_files', 'product_files', 'reviews',
            'testimonials', 'blog_posts', 'messages', 'message_replies', 'settings', 'users',
        ];
        if (in_array($table, $protectedDeleteTables, true)) {
            require_once __DIR__ . '/mailer_lib.php';
            $auth = wmResolveAuthenticatedUser($pdo);
            if ($auth === null || !in_array((string)($auth['user']['role'] ?? ''), wmAdminRoles(), true)) {
                sendJson(403, ['error' => 'Suppression réservée aux administrateurs.']);
            }
        }
        $stmt = $pdo->prepare(sprintf(
            'UPDATE "%s" SET "deleted" = true, "updated_at" = :now_ts WHERE "id" = :id RETURNING "id"',
            $table
        ));
        $stmt->execute([':now_ts' => $nowMs, ':id' => $id]);
        if (!$stmt->fetch()) {
            sendJson(404, ['error' => 'Introuvable']);
        }
        http_response_code(204);
        exit;
    }

    sendJson(405, ['error' => 'Méthode non autorisée']);
} catch (Throwable $e) {
    $codeNum = (int)$e->getCode();
    $codeMap = [
        1001 => ['code' => 'DRIVER_MISSING', 'error' => 'Extension PHP pdo_pgsql non activée sur l’hébergement.'],
        1002 => ['code' => 'ENV_MISSING', 'error' => 'Fichier .env PostgreSQL absent ou incomplet sur le serveur.'],
        1003 => ['code' => 'CONN_ERROR', 'error' => 'Connexion PostgreSQL impossible (vérifiez PGHOST, identifiants et PGSSL dans .env).'],
    ];
    if (isset($codeMap[$codeNum])) {
        sendJson(500, $codeMap[$codeNum]);
    }
    $sqlState = ($e instanceof PDOException) ? (string)$e->getCode() : '';
    if ($sqlState === '42P01') {
        sendJson(500, [
            'code' => 'TABLE_NOT_FOUND',
            'sqlstate' => '42P01',
            'error' => 'Table introuvable dans cette base PostgreSQL (vérifiez PGDATABASE dans .env ou importez drizzle/init-lws.sql).',
        ]);
    }
    if ($sqlState === '42501') {
        sendJson(500, [
            'code' => 'PERMISSION_DENIED',
            'sqlstate' => '42501',
            'error' => 'Droits PostgreSQL insuffisants pour cet utilisateur sur les tables : exécutez GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public dans phpPgAdmin.',
        ]);
    }
    error_log('[tables.php] Query error (' . $sqlState . '): ' . $e->getMessage());
    sendJson(500, [
        'code' => 'QUERY_ERROR',
        'sqlstate' => $sqlState,
        'error' => 'Erreur serveur lors de la requête en base de données.',
    ]);
}
