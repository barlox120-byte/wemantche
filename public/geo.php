<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

function sendGeo(array $payload): void {
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getClientPublicIp(): string {
    $candidates = [];
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        $candidates[] = (string)$_SERVER['HTTP_CF_CONNECTING_IP'];
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        foreach (explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']) as $part) {
            $candidates[] = trim($part);
        }
    }
    if (!empty($_SERVER['HTTP_X_REAL_IP'])) {
        $candidates[] = (string)$_SERVER['HTTP_X_REAL_IP'];
    }
    if (!empty($_SERVER['REMOTE_ADDR'])) {
        $candidates[] = (string)$_SERVER['REMOTE_ADDR'];
    }

    foreach ($candidates as $raw) {
        $valid = filter_var($raw, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
        if ($valid !== false) {
            return $valid;
        }
    }
    return '';
}

function httpGetJson(string $url): ?array {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 2,
                CURLOPT_CONNECTTIMEOUT => 1,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_USERAGENT => 'WemantcheAnalytics/1.0',
            ]);
            $raw = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if (is_string($raw) && $code >= 200 && $code < 300) {
                $decoded = json_decode($raw, true);
                return is_array($decoded) ? $decoded : null;
            }
        }
    }

    $ctx = stream_context_create([
        'http' => [
            'timeout' => 2,
            'header' => "User-Agent: WemantcheAnalytics/1.0\r\n",
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if (is_string($raw) && $raw !== '') {
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : null;
    }
    return null;
}

$headerCode = '';
foreach (['HTTP_CF_IPCOUNTRY', 'HTTP_X_COUNTRY_CODE', 'HTTP_GEOIP_COUNTRY_CODE', 'HTTP_X_VERCEL_IP_COUNTRY'] as $hk) {
    $val = strtoupper(trim((string)($_SERVER[$hk] ?? '')));
    if (preg_match('/^[A-Z]{2}$/', $val) && $val !== 'XX' && $val !== 'T1') {
        $headerCode = $val;
        break;
    }
}

$ip = getClientPublicIp();
if ($ip === '') {
    sendGeo([
        'country' => '',
        'country_code' => $headerCode,
        'region' => '',
        'city' => '',
        'source' => $headerCode !== '' ? 'header' : 'local',
    ]);
}

$cacheFile = rtrim(sys_get_temp_dir(), '/\\') . '/wm_geo_' . sha1($ip) . '.json';
if (is_file($cacheFile) && (time() - (int)@filemtime($cacheFile)) < 86400) {
    $cachedRaw = @file_get_contents($cacheFile);
    if (is_string($cachedRaw)) {
        $cached = json_decode($cachedRaw, true);
        if (is_array($cached) && !empty($cached['country_code'])) {
            sendGeo($cached);
        }
    }
}

$result = [
    'country' => '',
    'country_code' => $headerCode,
    'region' => '',
    'city' => '',
    'source' => $headerCode !== '' ? 'header' : 'unavailable',
];

$data = httpGetJson('https://ipwho.is/' . rawurlencode($ip) . '?lang=fr');
if (is_array($data) && !empty($data['success']) && !empty($data['country_code'])) {
    $result = [
        'country' => (string)($data['country'] ?? ''),
        'country_code' => strtoupper((string)$data['country_code']),
        'region' => (string)($data['region'] ?? ''),
        'city' => (string)($data['city'] ?? ''),
        'source' => 'ipwho',
    ];
} else {
    $fallback = httpGetJson('http://ip-api.com/json/' . rawurlencode($ip) . '?lang=fr&fields=status,country,countryCode,regionName,city');
    if (is_array($fallback) && ($fallback['status'] ?? '') === 'success' && !empty($fallback['countryCode'])) {
        $result = [
            'country' => (string)($fallback['country'] ?? ''),
            'country_code' => strtoupper((string)$fallback['countryCode']),
            'region' => (string)($fallback['regionName'] ?? ''),
            'city' => (string)($fallback['city'] ?? ''),
            'source' => 'ipapi',
        ];
    }
}

if (!empty($result['country_code'])) {
    @file_put_contents($cacheFile, json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

sendGeo($result);
