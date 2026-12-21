<?php
declare(strict_types=1);

/**
 * Passerelle SEO / AEO / GEO dynamique pour hébergement LWS (Apache + PHP + PostgreSQL).
 * Sert /sitemap.xml, /llms.txt, /llms-full.txt et /ai-context.json depuis la base live,
 * avec repli gracieux sur les données statiques si PostgreSQL est indisponible.
 */

function loadEnvSeo(): void {
    $candidates = [__DIR__ . '/.env', dirname(__DIR__) . '/.env'];
    foreach ($candidates as $file) {
        if (!is_file($file) || !is_readable($file)) continue;
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) continue;
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || strpos($trimmed, '#') === 0) continue;
            $eqPos = strpos($trimmed, '=');
            if ($eqPos === false) continue;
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

loadEnvSeo();

function getBaseOrigin(): string {
    $appUrl = trim((string)(getenv('APP_URL') ?: ''));
    if ($appUrl !== '' && preg_match('#^https?://#i', $appUrl) && strpos($appUrl, 'MY_APP_URL') === false) {
        return rtrim($appUrl, '/');
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $proto = $https ? 'https' : 'http';
    $host = (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'wemantche.com');
    return $proto . '://' . $host;
}

function tryGetSeoPdo(): ?PDO {
    if (!extension_loaded('pdo_pgsql')) return null;
    $host = getenv('PGHOST') ?: '127.0.0.1';
    $port = getenv('PGPORT') ?: '5432';
    $dbname = getenv('PGDATABASE') ?: '';
    $user = getenv('PGUSER') ?: '';
    $password = getenv('PGPASSWORD') ?: '';
    if ($dbname === '' || $user === '') return null;
    $sslRaw = strtolower(trim((string)(getenv('PGSSL') ?: 'false')));
    $dsn = sprintf('pgsql:host=%s;port=%s;dbname=%s', $host, $port, $dbname);
    if ($sslRaw === 'true' || $sslRaw === 'require' || $sslRaw === '1') {
        $dsn .= ';sslmode=require';
    }
    try {
        return new PDO($dsn, $user, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    } catch (Throwable $e) {
        return null;
    }
}

function xmlEscape(string $str): string {
    return htmlspecialchars($str, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function fetchSeoRows(?PDO $pdo, string $sql): array {
    if (!$pdo) return [];
    try {
        return $pdo->query($sql)->fetchAll() ?: [];
    } catch (Throwable $e) {
        return [];
    }
}

$action = strtolower(trim((string)($_GET['__action'] ?? 'sitemap')));
$origin = getBaseOrigin();
$pdo = tryGetSeoPdo();

$products = fetchSeoRows($pdo, "SELECT id, title, short_description, type, level, pages, language, price, promo_price, is_free, rating, image_url, updated_at, created_at FROM products WHERE status = 'publié' AND COALESCE(deleted, false) = false ORDER BY downloads DESC LIMIT 2000");
$categories = fetchSeoRows($pdo, "SELECT id, name, slug, updated_at FROM categories WHERE COALESCE(active, true) = true AND COALESCE(deleted, false) = false");
$posts = fetchSeoRows($pdo, "SELECT slug, title, category, excerpt, seo_description, image_url, updated_at, created_at FROM blog_posts WHERE COALESCE(published, false) = true AND COALESCE(is_draft, false) = false AND COALESCE(deleted, false) = false ORDER BY created_at DESC LIMIT 1000");
$docTypes = fetchSeoRows($pdo, "SELECT * FROM doc_types WHERE COALESCE(active, true) = true AND COALESCE(deleted, false) = false ORDER BY sort_order ASC");
$rawDeadlines = fetchSeoRows($pdo, "SELECT * FROM deadlines WHERE COALESCE(active, true) = true AND COALESCE(deleted, false) = false ORDER BY sort_order ASC");
$legacyDlIds = ['dl-6h', 'dl-12h', 'dl-24h', 'dl-48h', 'dl-72h', 'dl-5j', 'dl-7j', 'dl-10j', 'dl-15j'];
$allLegacyDl = !empty($rawDeadlines);
foreach ($rawDeadlines as $dl) {
    if (!in_array((string)($dl['id'] ?? ''), $legacyDlIds, true)) {
        $allLegacyDl = false;
        break;
    }
}
$deadlines = (empty($rawDeadlines) || $allLegacyDl) ? [
    ['id' => 'dl-express', 'label' => 'Express', 'badge' => 'Prioritaire', 'description' => "Livraison dans le délai le plus court possible. Cette option peut faire l'objet d'un supplément tarifaire.", 'fee_percent' => 30, 'fee_fixed' => 0],
    ['id' => 'dl-standard', 'label' => 'Standard', 'badge' => '', 'description' => 'Délai de livraison habituel, adapté à la majorité des commandes.', 'fee_percent' => 0, 'fee_fixed' => 0],
    ['id' => 'dl-prolonge', 'label' => 'Prolongé', 'badge' => '', 'description' => 'Délai supplémentaire permettant un travail approfondi, des recherches et une meilleure vérification du document.', 'fee_percent' => 0, 'fee_fixed' => 0],
] : array_map(static fn($dl) => [
    'id' => $dl['id'],
    'label' => $dl['label'],
    'badge' => (string)($dl['badge'] ?? ''),
    'description' => (string)($dl['description'] ?? ''),
    'fee_percent' => (int)($dl['fee_percent'] ?? 0),
    'fee_fixed' => (int)($dl['fee_fixed'] ?? 0),
], $rawDeadlines);

if ($action === 'sitemap') {
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=1800');

    $urls = [
        ['loc' => $origin . '/', 'changefreq' => 'daily', 'priority' => '1.0'],
        ['loc' => $origin . '/catalogue', 'changefreq' => 'daily', 'priority' => '0.9'],
        ['loc' => $origin . '/commande-sur-mesure', 'changefreq' => 'weekly', 'priority' => '0.9'],
        ['loc' => $origin . '/blog', 'changefreq' => 'daily', 'priority' => '0.8'],
        ['loc' => $origin . '/contact', 'changefreq' => 'monthly', 'priority' => '0.7'],
        ['loc' => $origin . '/mentions-legales', 'changefreq' => 'yearly', 'priority' => '0.3'],
        ['loc' => $origin . '/confidentialite', 'changefreq' => 'yearly', 'priority' => '0.3'],
    ];

    foreach ($categories as $c) {
        $urls[] = [
            'loc' => $origin . '/catalogue?cat=' . rawurlencode((string)$c['slug']),
            'lastmod' => !empty($c['updated_at']) ? gmdate('c', (int)floor(((int)$c['updated_at']) / 1000)) : null,
            'changefreq' => 'weekly',
            'priority' => '0.8',
        ];
    }
    foreach ($docTypes as $dt) {
        $urls[] = [
            'loc' => $origin . '/commande-sur-mesure?type=' . rawurlencode((string)$dt['id']),
            'lastmod' => !empty($dt['updated_at']) ? gmdate('c', (int)floor(((int)$dt['updated_at']) / 1000)) : null,
            'changefreq' => 'weekly',
            'priority' => '0.8',
        ];
    }
    foreach ($products as $p) {
        $img = trim((string)($p['image_url'] ?? ''));
        if ($img !== '' && strpos($img, 'data:') !== 0 && !preg_match('#^https?://#i', $img)) {
            $img = $origin . ($img[0] === '/' ? $img : '/' . $img);
        } elseif (strpos($img, 'data:') === 0) {
            $img = '';
        }
        $ts = (int)($p['updated_at'] ?: $p['created_at'] ?: 0);
        $urls[] = [
            'loc' => $origin . '/produit?id=' . rawurlencode((string)$p['id']),
            'lastmod' => $ts > 0 ? gmdate('c', (int)floor($ts / 1000)) : null,
            'changefreq' => 'weekly',
            'priority' => '0.8',
            'image' => $img,
            'imageTitle' => (string)$p['title'],
        ];
    }
    foreach ($posts as $post) {
        $img = trim((string)($post['image_url'] ?? ''));
        if ($img !== '' && strpos($img, 'data:') !== 0 && !preg_match('#^https?://#i', $img)) {
            $img = $origin . ($img[0] === '/' ? $img : '/' . $img);
        } elseif (strpos($img, 'data:') === 0) {
            $img = '';
        }
        $ts = (int)($post['updated_at'] ?: $post['created_at'] ?: 0);
        $urls[] = [
            'loc' => $origin . '/article?slug=' . rawurlencode((string)$post['slug']),
            'lastmod' => $ts > 0 ? gmdate('c', (int)floor($ts / 1000)) : null,
            'changefreq' => 'monthly',
            'priority' => '0.7',
            'image' => $img,
            'imageTitle' => (string)$post['title'],
        ];
    }

    echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
    echo "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:image=\"http://www.google.com/schemas/sitemap-image/1.1\">\n";
    foreach ($urls as $u) {
        echo "  <url>\n";
        echo '    <loc>' . xmlEscape($u['loc']) . "</loc>\n";
        if (!empty($u['lastmod'])) {
            echo '    <lastmod>' . xmlEscape($u['lastmod']) . "</lastmod>\n";
        }
        echo '    <changefreq>' . $u['changefreq'] . "</changefreq>\n";
        echo '    <priority>' . $u['priority'] . "</priority>\n";
        if (!empty($u['image'])) {
            echo "    <image:image>\n";
            echo '      <image:loc>' . xmlEscape($u['image']) . "</image:loc>\n";
            if (!empty($u['imageTitle'])) {
                echo '      <image:title>' . xmlEscape($u['imageTitle']) . "</image:title>\n";
            }
            echo "    </image:image>\n";
        }
        echo "  </url>\n";
    }
    echo "</urlset>\n";
    exit;
}

if ($action === 'llms') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: public, max-age=1800');
    if (empty($docTypes) && is_file(__DIR__ . '/llms.txt')) {
        readfile(__DIR__ . '/llms.txt');
        exit;
    }
    echo "# WEMANTCHE REDACTION\n\n";
    echo "> Plateforme de rédaction sur mesure et bibliothèque de modèles de documents académiques et professionnels basée à Cotonou (Bénin).\n\n";
    echo "## Pages principales\n";
    echo "- [Accueil]($origin/)\n";
    echo "- [Catalogue]($origin/catalogue)\n";
    echo "- [Commande sur mesure]($origin/commande-sur-mesure)\n";
    echo "- [Blog & Conseils]($origin/blog)\n";
    echo "- [Contact]($origin/contact)\n\n";
    if (!empty($docTypes)) {
        echo "## Tarifs sur mesure (FCFA)\n";
        foreach ($docTypes as $dt) {
            $price = number_format((int)$dt['fixed_price'], 0, ',', ' ');
            $extra = number_format((int)$dt['extra_page_fee'], 0, ',', ' ');
            echo "- [{$dt['name']}]($origin/commande-sur-mesure?type=" . rawurlencode((string)$dt['id']) . ") : {$price} FCFA (seuil {$dt['page_threshold']} p., +{$extra} FCFA/page)\n";
        }
    }
    echo "\n## Délais de livraison\n";
    foreach ($deadlines as $dl) {
        $badge = trim((string)($dl['badge'] ?? '')) !== '' ? ' (' . $dl['badge'] . ')' : '';
        $fee = ((int)$dl['fee_percent'] > 0) ? ' (+' . (int)$dl['fee_percent'] . ' %)' : ' (sans supplément)';
        $desc = trim((string)($dl['description'] ?? '')) !== '' ? ' : ' . $dl['description'] : '';
        echo "- **{$dl['label']}{$badge}**{$fee}{$desc}\n";
    }
    echo "\n## Réseaux officiels & Conception\n";
    echo "- **Facebook** : https://www.facebook.com/profile.php?id=61574055875056\n";
    echo "- **TikTok** : https://www.tiktok.com/@wemantche0\n";
    echo "- **Conception & réalisation** : Site créé par [MEVI Cyprien](https://cyprienmevi.vercel.app/) (Web Designer) en collaboration avec WEMANTCHE.\n";
    echo "\n## Ressources GEO\n- [Contexte complet]($origin/llms-full.txt)\n- [JSON structuré]($origin/ai-context.json)\n- [Sitemap XML]($origin/sitemap.xml)\n";
    exit;
}

if ($action === 'llms-full') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: public, max-age=1800');
    if (empty($docTypes) && empty($products) && is_file(__DIR__ . '/llms-full.txt')) {
        readfile(__DIR__ . '/llms-full.txt');
        exit;
    }
    echo "# WEMANTCHE REDACTION — Contexte complet (GEO / AEO)\n\n";
    if (!empty($docTypes)) {
        echo "## Tarifs sur mesure (FCFA)\n";
        foreach ($docTypes as $dt) {
            $price = number_format((int)$dt['fixed_price'], 0, ',', ' ');
            echo "- **{$dt['name']}** : {$price} FCFA -> {$origin}/commande-sur-mesure?type=" . rawurlencode((string)$dt['id']) . "\n";
        }
        echo "\n";
    }
    if (!empty($products)) {
        echo "## Catalogue (" . count($products) . " documents)\n";
        foreach (array_slice($products, 0, 60) as $p) {
            $price = !empty($p['is_free']) ? 'Gratuit' : number_format((int)($p['promo_price'] ?: $p['price']), 0, ',', ' ') . ' FCFA';
            echo "- **{$p['title']}** ({$p['type']}, {$p['pages']} p., {$price}) -> {$origin}/produit?id=" . rawurlencode((string)$p['id']) . "\n";
        }
        echo "\n";
    }
    if (!empty($posts)) {
        echo "## Articles & Guides (" . count($posts) . " publiés)\n";
        foreach (array_slice($posts, 0, 40) as $post) {
            echo "- **{$post['title']}** -> {$origin}/article?slug=" . rawurlencode((string)$post['slug']) . "\n";
        }
    }
    echo "\n## Réseaux officiels & Conception\n";
    echo "- **Facebook** : https://www.facebook.com/profile.php?id=61574055875056\n";
    echo "- **TikTok** : https://www.tiktok.com/@wemantche0\n";
    echo "- **Conception & réalisation** : Site créé par [MEVI Cyprien](https://cyprienmevi.vercel.app/) (Web Designer) en collaboration avec WEMANTCHE.\n";
    exit;
}

if ($action === 'ai-context') {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=1800');
    if (empty($docTypes) && empty($products) && is_file(__DIR__ . '/ai-context.json')) {
        readfile(__DIR__ . '/ai-context.json');
        exit;
    }
    echo json_encode([
        'brand' => 'WEMANTCHE REDACTION',
        'url' => $origin,
        'locale' => 'fr-BJ',
        'currency' => 'XOF',
        'location' => ['city' => 'Cotonou', 'region' => 'Littoral', 'country' => 'BJ'],
        'contact' => ['email' => 'contact@wemantche.com', 'whatsapp' => '+229 01 49 48 98 71'],
        'socialProfiles' => [
            'facebook' => 'https://www.facebook.com/profile.php?id=61574055875056',
            'tiktok' => 'https://www.tiktok.com/@wemantche0',
        ],
        'creator' => [
            'name' => 'MEVI Cyprien',
            'role' => 'Web Designer',
            'url' => 'https://cyprienmevi.vercel.app/',
            'collaboration' => 'WEMANTCHE',
        ],
        'customServices' => array_map(static fn($dt) => [
            'id' => $dt['id'],
            'name' => $dt['name'],
            'basePriceXof' => (int)$dt['fixed_price'],
            'delays' => [
                'express' => (string)($dt['delay_express'] ?? ''),
                'standard' => (string)($dt['delay_standard'] ?? ''),
                'prolonge' => (string)($dt['delay_prolonge'] ?? ''),
            ],
            'url' => $origin . '/commande-sur-mesure?type=' . rawurlencode((string)$dt['id']),
        ], $docTypes),
        'deadlines' => $deadlines,
        'featuredProducts' => array_map(static fn($p) => [
            'id' => $p['id'],
            'title' => $p['title'],
            'type' => $p['type'],
            'pages' => (int)$p['pages'],
            'isFree' => (bool)$p['is_free'],
            'url' => $origin . '/produit?id=' . rawurlencode((string)$p['id']),
        ], array_slice($products, 0, 25)),
        'articles' => array_map(static fn($post) => [
            'slug' => $post['slug'],
            'title' => $post['title'],
            'category' => $post['category'],
            'url' => $origin . '/article?slug=' . rawurlencode((string)$post['slug']),
        ], array_slice($posts, 0, 25)),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
