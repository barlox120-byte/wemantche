<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/mailer_lib.php';

const GROQ_API_BASE = 'https://api.groq.com/openai/v1';

function readAiJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function stripThinkingTags(string $text): string {
    $cleaned = preg_replace('/<think>[\s\S]*?<\/think>/i', '', $text) ?? $text;
    $cleaned = preg_replace('/<think>[\s\S]*$/i', '', $cleaned) ?? $cleaned;
    $cleaned = preg_replace("/\n{3,}/", "\n\n", $cleaned) ?? $cleaned;
    return trim($cleaned);
}

function sanitizeMessagesInput($rawMessages): array {
    if (!is_array($rawMessages)) {
        return [];
    }
    $out = [];
    foreach ($rawMessages as $item) {
        if (!is_array($item)) {
            continue;
        }
        $role = ($item['role'] ?? '') === 'assistant' ? 'assistant' : (($item['role'] ?? '') === 'user' ? 'user' : null);
        if ($role === null) {
            continue;
        }
        $content = trim(str_replace("\0", '', (string)($item['content'] ?? '')));
        if ($content === '') {
            continue;
        }
        $content = mb_substr($content, 0, 900, 'UTF-8');
        $out[] = ['role' => $role, 'content' => $content];
    }
    if (count($out) > 10) {
        $out = array_slice($out, -10);
    }
    while (count($out) > 0 && $out[0]['role'] !== 'user') {
        array_shift($out);
    }
    return $out;
}

function groqHttpRequest(string $method, string $url, string $apiKey, ?array $payload = null): array {
    $headers = [
        'Authorization: Bearer ' . $apiKey,
        'Accept: application/json',
        'Content-Type: application/json',
        'User-Agent: WEMANTCHE-Redaction/1.0',
    ];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 22);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 6);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        if ($method === 'POST') {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        }
        $body = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ['status' => $status, 'body' => is_string($body) ? json_decode($body, true) : null];
    }

    $ctx = stream_context_create([
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'content' => $method === 'POST' ? (json_encode($payload ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}') : '',
            'timeout' => 22,
            'ignore_errors' => true,
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    $status = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
        $status = (int)$m[1];
    }
    return ['status' => $status, 'body' => is_string($raw) ? json_decode($raw, true) : null];
}

function fetchActiveGroqModels(string $apiKey): array {
    $cacheFile = sys_get_temp_dir() . '/wm_groq_models.json';
    if (is_file($cacheFile) && (time() - (int)filemtime($cacheFile)) < 1800) {
        $raw = @file_get_contents($cacheFile);
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded) && !empty($decoded)) {
                return $decoded;
            }
        }
    }
    $res = groqHttpRequest('GET', GROQ_API_BASE . '/models', $apiKey);
    $list = is_array($res['body']['data'] ?? null) ? $res['body']['data'] : [];
    if (!empty($list)) {
        @file_put_contents($cacheFile, json_encode($list));
    }
    return $list;
}

function selectGroqModel(array $models, string $override = ''): string {
    $excluded = ['whisper', 'tts', 'guard', 'safeguard', 'embed', 'rerank', 'playai', 'orpheus'];
    $active = [];
    foreach ($models as $m) {
        if (!is_array($m) || empty($m['id']) || ($m['active'] ?? true) === false) {
            continue;
        }
        $lower = strtolower((string)$m['id']);
        $skip = false;
        foreach ($excluded as $bad) {
            if (strpos($lower, $bad) !== false) {
                $skip = true;
                break;
            }
        }
        if (!$skip) {
            $active[] = (string)$m['id'];
        }
    }

    if ($override !== '') {
        foreach ($active as $id) {
            if (strcasecmp($id, $override) === 0) {
                return $id;
            }
        }
        if (empty($active)) {
            return $override;
        }
    }

    $prefixes = ['qwen/qwen3', 'qwen3', 'qwen-', 'qwen/', 'deepseek-r1', 'deepseek/', 'deepseek'];
    foreach ($prefixes as $prefix) {
        foreach ($active as $id) {
            if (strpos(strtolower($id), $prefix) !== false) {
                return $id;
            }
        }
    }
    foreach ($active as $id) {
        if (strpos(strtolower($id), 'llama-3.3-70b') !== false) {
            return $id;
        }
    }
    return $active[0] ?? ($override !== '' ? $override : 'qwen/qwen3-32b');
}

function checkAiRateLimit(string $ip): bool {
    $key = sha1($ip ?: 'unknown');
    $file = sys_get_temp_dir() . '/wm_ai_rl_' . $key . '.json';
    $now = time();
    $window = 300;
    $timestamps = [];
    if (is_file($file)) {
        $raw = @file_get_contents($file);
        if (is_string($raw)) {
            $arr = json_decode($raw, true);
            if (is_array($arr)) {
                foreach ($arr as $ts) {
                    if (is_int($ts) && ($now - $ts) < $window) {
                        $timestamps[] = $ts;
                    }
                }
            }
        }
    }
    if (count($timestamps) >= 24) {
        return false;
    }
    $timestamps[] = $now;
    @file_put_contents($file, json_encode($timestamps));
    return true;
}

function buildWemantcheSystemPrompt(?PDO $pdo): string {
    $docTypes = [];
    $deadlines = [];
    $products = [];
    $posts = [];
    if ($pdo !== null) {
        try {
            $docTypes = $pdo->query('SELECT "name", "fixed_price", "page_threshold", "extra_page_fee", "min_pages", "max_pages" FROM "doc_types" WHERE ("deleted" = false OR "deleted" IS NULL) AND "active" = true ORDER BY "sort_order" ASC LIMIT 50')->fetchAll();
            $deadlines = $pdo->query('SELECT "label", "fee_percent", "fee_fixed" FROM "deadlines" WHERE ("deleted" = false OR "deleted" IS NULL) AND "active" = true ORDER BY "sort_order" ASC LIMIT 25')->fetchAll();
            $products = $pdo->query('SELECT "id", "title", "category", "price", "promo_price", "is_free", "pages" FROM "products" WHERE ("deleted" = false OR "deleted" IS NULL) AND "status" = \'publié\' LIMIT 20')->fetchAll();
            $posts = $pdo->query('SELECT "id", "title", "slug", "category" FROM "blog_posts" WHERE ("deleted" = false OR "deleted" IS NULL) AND "published" = true AND ("is_draft" = false OR "is_draft" IS NULL) LIMIT 10')->fetchAll();
        } catch (Throwable $ignored) {
        }
    }

    $lines = [
        'Tu es WEMANTCHE Assistant, l’assistant officiel de WEMANTCHE REDACTION (Cotonou, Bénin · Afrique francophone).',
        '',
        'RÈGLE ABSOLUE DE PÉRIMÈTRE (STRICTEMENT HORS-SUJET INTERDIT) :',
        '1. Réponds UNIQUEMENT aux sujets liés à WEMANTCHE REDACTION : rédaction sur mesure, modèles du catalogue, tarifs en FCFA, délais, options, configurateur (/commande-sur-mesure), paiement FedaPay (Mobile Money MTN/Moov/Celtiis/Wave et carte bancaire), /espace-client, garantie anti-plagiat, révision gratuite 7 jours, blog et contact (contact@wemantche.com, +229 01 49 48 98 71, Cotonou Bénin).',
        '2. Refuse poliment en 1 à 2 phrases toute question hors sujet (code informatique, politique, cuisine, météo, devoirs complets gratuits dans le chat, etc.) et oriente vers /commande-sur-mesure, /catalogue ou /contact.',
        '3. Code promo catalogue WELCOME10 (-10 %). Réponds en français concis et sans inventer de tarifs.',
        '',
        '=== TARIFS SUR MESURE ===',
    ];
    foreach ($docTypes as $dt) {
        $base = number_format((int)($dt['fixed_price'] ?? 0), 0, ',', ' ');
        $lines[] = sprintf('- %s : %s FCFA (plage %d-%d p.)', (string)$dt['name'], $base, (int)($dt['min_pages'] ?? 1), (int)($dt['max_pages'] ?? 100));
    }
    $lines[] = '';
    $lines[] = '=== DÉLAIS ===';
    foreach ($deadlines as $dl) {
        $pct = (int)($dl['fee_percent'] ?? 0);
        $fix = (int)($dl['fee_fixed'] ?? 0);
        $fee = ($pct === 0 && $fix === 0) ? 'sans frais' : ('+' . $pct . '%' . ($fix > 0 ? ' + ' . $fix . ' FCFA' : ''));
        $lines[] = sprintf('- %s : %s', (string)$dl['label'], $fee);
    }
    $lines[] = '';
    $lines[] = '=== EXTRAIT DU CATALOGUE ===';
    foreach ($products as $p) {
        $price = !empty($p['is_free']) ? 'Gratuit' : (number_format((int)(($p['promo_price'] ?? 0) > 0 ? $p['promo_price'] : ($p['price'] ?? 0)), 0, ',', ' ') . ' FCFA');
        $lines[] = sprintf('- %s (%s, %s) -> /produit/%s', (string)$p['title'], (string)($p['category'] ?? ''), $price, (string)$p['id']);
    }
    if (!empty($posts)) {
        $lines[] = '';
        $lines[] = '=== ARTICLES DU BLOG ===';
        foreach ($posts as $b) {
            $lines[] = sprintf('- %s -> /blog/%s', (string)$b['title'], (string)(($b['slug'] ?? '') ?: $b['id']));
        }
    }
    return implode("\n", $lines);
}

$action = trim((string)($_GET['__action'] ?? ''));
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $apiKey = getEnvStr('GROQ_API_KEY');
    $override = getEnvStr('GROQ_MODEL');

    if ($action === 'status' && $method === 'GET') {
        if ($apiKey === '') {
            sendJson(200, ['configured' => false, 'provider' => 'groq', 'model' => $override ?: 'qwen / deepseek']);
        }
        $models = fetchActiveGroqModels($apiKey);
        sendJson(200, ['configured' => true, 'provider' => 'groq', 'model' => selectGroqModel($models, $override)]);
    }

    if ($action === 'chat' && $method === 'POST') {
        $ip = (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
        $ip = trim(explode(',', $ip)[0]);
        if (!checkAiRateLimit($ip)) {
            sendJson(429, ['error' => 'Vous envoyez trop de messages rapidement. Veuillez patienter quelques instants.']);
        }
        if ($apiKey === '') {
            sendJson(503, [
                'code' => 'GROQ_NOT_CONFIGURED',
                'error' => 'Assistant IA non configuré (GROQ_API_KEY manquant dans .env).',
            ]);
        }

        $body = readAiJsonBody();
        $history = sanitizeMessagesInput($body['messages'] ?? null);
        if (empty($history)) {
            sendJson(400, ['error' => 'Veuillez saisir votre question.']);
        }

        $pdo = null;
        try {
            $pdo = getPdo();
        } catch (Throwable $ignored) {
        }
        $systemPrompt = buildWemantcheSystemPrompt($pdo);
        $models = fetchActiveGroqModels($apiKey);
        $model = selectGroqModel($models, $override);

        $messages = array_merge([['role' => 'system', 'content' => $systemPrompt]], $history);
        $resp = groqHttpRequest('POST', GROQ_API_BASE . '/chat/completions', $apiKey, [
            'model' => $model,
            'temperature' => 0.3,
            'max_tokens' => 1024,
            'messages' => $messages,
        ]);

        if (($resp['status'] === 400 || $resp['status'] === 404) && !empty($models)) {
            $alt = selectGroqModel(array_values(array_filter($models, static fn($m) => ($m['id'] ?? '') !== $model)), '');
            if ($alt !== '' && $alt !== $model) {
                $model = $alt;
                $resp = groqHttpRequest('POST', GROQ_API_BASE . '/chat/completions', $apiKey, [
                    'model' => $model,
                    'temperature' => 0.3,
                    'max_tokens' => 1024,
                    'messages' => $messages,
                ]);
            }
        }

        $rawReply = (string)($resp['body']['choices'][0]['message']['content'] ?? '');
        $cleaned = stripThinkingTags($rawReply);
        if ($resp['status'] < 200 || $resp['status'] >= 300 || $cleaned === '') {
            sendJson(502, ['error' => 'L’assistant est momentanément indisponible. Contactez-nous via /contact.']);
        }

        sendJson(200, [
            'reply' => $cleaned,
            'model' => $model,
            'provider' => 'groq',
        ]);
    }

    sendJson(404, ['error' => 'Endpoint AI introuvable.']);
} catch (Throwable $e) {
    error_log('[ai.php] Error: ' . $e->getMessage());
    sendJson(500, ['error' => 'Erreur serveur de l’assistant IA.']);
}
