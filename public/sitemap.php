<?php
// /sitemap.xml: páginas públicas y perfiles visibles, con su última modificación.

require __DIR__ . '/api/lib/site.php';

ini_set('display_errors', '0');
ini_set('log_errors', '1');

try {
    $base = base_url(config()) ?? throw new RuntimeException('Sin dominio: define base_url en config.php.');
    // Cambiar las fotos también actualiza el perfil.
    $profiles = db()->query(
        'SELECT t.slug, DATE(GREATEST(t.updated_at, COALESCE(MAX(p.created_at), t.updated_at))) AS lastmod
         FROM talent t LEFT JOIN photos p ON p.talent_id = t.id
         WHERE t.visible = 1 GROUP BY t.id ORDER BY t.orden, t.id'
    )->fetchAll();
    $legal = db()->query("SELECT privacidad <> '' AS privacidad, terminos <> '' AS terminos FROM settings WHERE id = 1")->fetch();
} catch (Throwable $e) {
    error_log(sprintf('%s: %s', $e::class, $e->getMessage()));
    http_response_code(503);
    header('Retry-After: 3600');
    exit;
}

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');
header('X-Content-Type-Options: nosniff');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach (array_keys(PAGES) as $path) {
    // Una página legal sin texto no aporta nada al buscador.
    if (!($legal[ltrim($path, '/')] ?? true)) {
        continue;
    }
    echo '  <url><loc>' . escape($base . $path) . "</loc></url>\n";
}
foreach ($profiles as $profile) {
    echo '  <url><loc>' . escape("$base/modelo/{$profile['slug']}") . "</loc><lastmod>{$profile['lastmod']}</lastmod></url>\n";
}
echo "</urlset>\n";
