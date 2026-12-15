<?php
// /robots.txt: es PHP porque la línea Sitemap exige la dirección completa del dominio.

require __DIR__ . '/api/lib/site.php';

ini_set('display_errors', '0');
ini_set('log_errors', '1');

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: public, max-age=3600');
echo "User-agent: *\nDisallow: /admin\nDisallow: /api/\n";
try {
    $base = base_url(config());
    echo $base === null ? '' : "\nSitemap: $base/sitemap.xml\n";
} catch (Throwable $e) {
    error_log($e->getMessage());
}
