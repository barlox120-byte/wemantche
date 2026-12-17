<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

function sendUploadJson(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    sendUploadJson(405, ['error' => 'Méthode non autorisée']);
}

$allowedFolders = [
    'products/images' => 'image',
    'products/thumbs' => 'image',
    'products/gallery' => 'image',
    'products/covers' => 'image',
    'products/files' => 'doc',
    'blog/images' => 'image',
    'blog/gallery' => 'image',
    'testimonials/photos' => 'image',
    'orders/files' => 'order_doc',
];

$imageExts = ['jpg', 'jpeg', 'png', 'webp', 'svg'];
$docExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'zip', 'rar'];
$orderDocExts = array_merge($docExts, ['jpg', 'jpeg', 'png', 'webp']);

$maxImageBytes = 8 * 1024 * 1024;
$maxDocBytes = 10 * 1024 * 1024;
$maxOrderDocBytes = 20 * 1024 * 1024;

function sanitizeBaseName(string $filename): string {
    $base = pathinfo($filename, PATHINFO_FILENAME);
    $translit = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $base);
    if (is_string($translit) && $translit !== '') {
        $base = $translit;
    }
    $slug = strtolower(preg_replace('/[^a-zA-Z0-9_-]+/', '-', $base) ?? '');
    $slug = trim($slug, '-_');
    if ($slug === '') {
        $slug = 'fichier';
    }
    return substr($slug, 0, 60);
}

function ensureUploadsDir(string $dir): bool {
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        return false;
    }
    $rootUploads = __DIR__ . '/uploads';
    $htaccessPath = $rootUploads . '/.htaccess';
    if (!is_file($htaccessPath)) {
        $rules = "<FilesMatch \"\\.(php|phtml|php[0-9]|phar|cgi|pl|py|jsp|asp|sh)$\">\n"
            . "  <IfModule mod_authz_core.c>\n"
            . "    Require all denied\n"
            . "  </IfModule>\n"
            . "  <IfModule !mod_authz_core.c>\n"
            . "    Order allow,deny\n"
            . "    Deny from all\n"
            . "  </IfModule>\n"
            . "</FilesMatch>\n"
            . "Options -Indexes\n";
        @file_put_contents($htaccessPath, $rules);
    }
    $productFilesDir = $rootUploads . '/products/files';
    if ($dir === $productFilesDir) {
        $pfHtaccess = $productFilesDir . '/.htaccess';
        if (!is_file($pfHtaccess)) {
            $pfRules = "<IfModule mod_headers.c>\n"
                . "  Header set Content-Disposition \"attachment\"\n"
                . "  Header set X-Content-Type-Options \"nosniff\"\n"
                . "</IfModule>\n";
            @file_put_contents($pfHtaccess, $pfRules);
        }
    }
    return true;
}

$contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));

$folder = 'products/files';
$originalName = '';
$ext = '';
$size = 0;
$tmpPath = null;
$rawBytes = null;

if (strpos($contentType, 'application/json') !== false) {
    $rawBody = file_get_contents('php://input');
    $payload = ($rawBody !== false && $rawBody !== '') ? json_decode($rawBody, true) : null;
    if (!is_array($payload)) {
        sendUploadJson(400, ['error' => 'Corps JSON invalide.']);
    }
    $folder = trim((string)($payload['folder'] ?? 'products/files'));
    $originalName = basename(trim((string)($payload['fileName'] ?? 'fichier.bin')));
    $dataUrl = (string)($payload['dataUrl'] ?? '');
    if (!preg_match('/^data:[^;]+;base64,(.+)$/s', $dataUrl, $matches)) {
        sendUploadJson(400, ['error' => 'Format de fichier base64 invalide.']);
    }
    $decoded = base64_decode($matches[1], true);
    if ($decoded === false || $decoded === '') {
        sendUploadJson(400, ['error' => 'Contenu du fichier illisible.']);
    }
    $rawBytes = $decoded;
    $size = strlen($decoded);
} else {
    $folder = trim((string)($_POST['folder'] ?? $_GET['folder'] ?? 'products/files'));
    if (!isset($_FILES['file'])) {
        sendUploadJson(400, ['error' => 'Aucun fichier reçu (vérifiez la limite upload_max_filesize du serveur).']);
    }
    $f = $_FILES['file'];
    $errCode = (int)($f['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($errCode !== UPLOAD_ERR_OK) {
        $msg = ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE)
            ? 'Le fichier dépasse la taille maximale autorisée par le serveur.'
            : 'Erreur lors du transfert du fichier (code ' . $errCode . ').';
        sendUploadJson(400, ['error' => $msg]);
    }
    $originalName = basename((string)($f['name'] ?? 'fichier.bin'));
    $tmpPath = (string)($f['tmp_name'] ?? '');
    $size = (int)($f['size'] ?? 0);
}

if (!isset($allowedFolders[$folder])) {
    sendUploadJson(400, ['error' => 'Dossier de destination non autorisé.']);
}

$kind = $allowedFolders[$folder];
$ext = strtolower((string)pathinfo($originalName, PATHINFO_EXTENSION));
$allowedExts = ($kind === 'image') ? $imageExts : (($kind === 'order_doc') ? $orderDocExts : $docExts);

if ($ext === '' || !in_array($ext, $allowedExts, true)) {
    sendUploadJson(400, ['error' => 'Extension « .' . $ext . ' » non autorisée.']);
}

$maxBytes = ($kind === 'image') ? $maxImageBytes : (($kind === 'order_doc') ? $maxOrderDocBytes : $maxDocBytes);
if ($size <= 0) {
    sendUploadJson(400, ['error' => 'Le fichier est vide.']);
}
if ($size > $maxBytes) {
    sendUploadJson(400, ['error' => 'Le fichier dépasse la taille maximale autorisée.']);
}

$targetDir = __DIR__ . '/uploads/' . $folder;
if (!ensureUploadsDir($targetDir)) {
    sendUploadJson(500, ['error' => 'Impossible de créer le dossier uploads sur le serveur LWS.']);
}

$slug = sanitizeBaseName($originalName);
$ts = base_convert((string)(int)round(microtime(true) * 1000), 10, 36);
$rand = bin2hex(random_bytes(3));
$storedName = $slug . '-' . $ts . '-' . $rand . '.' . $ext;
$destPath = $targetDir . '/' . $storedName;

$saved = false;
if ($rawBytes !== null) {
    $saved = @file_put_contents($destPath, $rawBytes) !== false;
} elseif ($tmpPath !== null && is_uploaded_file($tmpPath)) {
    $saved = @move_uploaded_file($tmpPath, $destPath);
}

if (!$saved) {
    sendUploadJson(500, ['error' => 'Échec de l’enregistrement du fichier dans uploads.']);
}

@chmod($destPath, 0644);

sendUploadJson(201, [
    'url' => '/uploads/' . $folder . '/' . $storedName,
    'fileName' => $originalName,
    'storedName' => $storedName,
    'ext' => $ext,
    'size' => $size,
]);
