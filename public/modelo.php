<?php
// Páginas públicas con su título, descripción y foto para buscadores y para la
// vista previa al compartir el enlace (WhatsApp, redes). Entrega el index.html
// compilado con esas etiquetas. Las fotos propias se dan en JPEG, en
// /modelo/<slug>/og.jpg y /portada.jpg (WhatsApp no muestra de forma fiable las
// vistas previas en WebP). Solo lee datos públicos: un perfil oculto responde igual
// que uno que no existe.

require __DIR__ . '/api/lib/site.php';

ini_set('display_errors', '0');
ini_set('log_errors', '1');

const OG_MAX_SIDE = 1200;

/**
 * Datos de una foto guardada: ['url'] si es una dirección https:// (datos de ejemplo)
 * o, si está dentro de uploads/, el tamaño que tendrá su versión JPEG. null si no
 * se puede usar.
 */
function preview_image(string $stored): ?array
{
    if (preg_match('#\Ahttps://[^\s"<>]+\z#', $stored)) {
        $unsplash = str_starts_with($stored, 'https://images.unsplash.com/');
        return ['url' => $unsplash ? strtok($stored, '?') . '?w=1200&q=80&fm=jpg&fit=max' : $stored];
    }
    $root = realpath(uploads_dir());
    if ($stored === '' || $root === false) {
        return null;
    }
    $file = realpath($root . '/' . $stored);
    if ($file === false || !str_starts_with($file, $root . DIRECTORY_SEPARATOR) || !is_file($file)) {
        return null;
    }
    [$width, $height, $type] = @getimagesize($file) ?: [0, 0, 0];
    if ($type !== IMAGETYPE_WEBP || $width < 1 || $height < 1) {
        return null;
    }
    $scale = min(1, OG_MAX_SIDE / max($width, $height));
    return [
        'file' => $file,
        'source' => [$width, $height],
        'width' => max(1, (int) round($width * $scale)),
        'height' => max(1, (int) round($height * $scale)),
    ];
}

/** Foto principal del perfil. */
function profile_photo(int $talentId): ?array
{
    $query = db()->prepare(
        'SELECT id, archivo FROM photos WHERE talent_id = ? ORDER BY principal DESC, orden, id LIMIT 1'
    );
    $query->execute([$talentId]);
    $photo = $query->fetch();
    $image = $photo ? preview_image($photo['archivo']) : null;
    return $image ? $image + ['version' => $photo['id']] : null;
}

/** Foto de portada; si no hay, la del primer evento publicado. */
function cover_photo(): ?array
{
    $stored = db()->query('SELECT hero_imagen FROM settings WHERE id = 1')->fetchColumn()
        ?: db()->query('SELECT imagen FROM events WHERE visible = 1 AND imagen IS NOT NULL ORDER BY orden, id LIMIT 1')->fetchColumn();
    $image = $stored ? preview_image($stored) : null;
    return $image ? $image + ['version' => substr(md5($stored), 0, 8)] : null;
}

function send_jpeg(array $photo): never
{
    $source = @imagecreatefromwebp($photo['file']);
    if (!$source) {
        throw new RuntimeException('No se pudo leer ' . $photo['file']);
    }
    $image = imagecreatetruecolor($photo['width'], $photo['height']);
    // JPEG no tiene transparencia: fondo blanco.
    imagefill($image, 0, 0, imagecolorallocate($image, 255, 255, 255));
    imagecopyresampled($image, $source, 0, 0, 0, 0, $photo['width'], $photo['height'], ...$photo['source']);
    header('Content-Type: image/jpeg');
    header('Cache-Control: public, max-age=3600');
    header('X-Content-Type-Options: nosniff');
    imagejpeg($image, null, 80);
    exit;
}

/** Sustituye el título y añade las etiquetas antes de </head>. */
function with_head(string $html, ?string $title, array $tags): string
{
    if ($title !== null) {
        $html = preg_replace_callback('#<title>.*?</title>#s', fn () => '<title>' . escape($title) . '</title>', $html, 1);
        $html = preg_replace('#\s*<meta name="description"[^>]*>#', '', $html);
    }
    $lines = '';
    foreach ($tags as [$attribute, $key, $value]) {
        $lines .= $attribute === 'rel'
            ? sprintf("  <link rel=\"%s\" href=\"%s\" />\n  ", $key, escape((string) $value))
            : sprintf("  <meta %s=\"%s\" content=\"%s\" />\n  ", $attribute, $key, escape((string) $value));
    }
    $end = strpos($html, '</head>');
    return $end === false ? $html : substr_replace($html, $lines, $end, 0);
}

/** Etiquetas comunes. $photo, de preview_image(); $imagePath, dónde se sirve si es propia. */
function head_tags(
    ?string $base,
    string $path,
    string $type,
    string $agency,
    string $title,
    string $description,
    ?array $photo,
    string $imagePath,
    string $alt,
): array {
    if ($base === null) {
        $photo = null;
    }
    $tags = [
        ['name', 'description', $description],
        ['property', 'og:type', $type],
        ['property', 'og:locale', 'es_LA'],
        ['property', 'og:site_name', $agency],
        ['property', 'og:title', $title],
        ['property', 'og:description', $description],
        ['name', 'twitter:card', $photo ? 'summary_large_image' : 'summary'],
        ['name', 'twitter:title', $title],
        ['name', 'twitter:description', $description],
    ];
    if ($base !== null) {
        $tags[] = ['rel', 'canonical', $base . $path];
        $tags[] = ['property', 'og:url', $base . $path];
    }
    if ($photo) {
        // ?v= cambia con la foto para que no se quede la anterior en caché.
        $image = $photo['url'] ?? "$base$imagePath?v={$photo['version']}";
        array_push($tags, ['property', 'og:image', $image], ['property', 'og:image:type', 'image/jpeg']);
        if (isset($photo['width'])) {
            array_push($tags, ['property', 'og:image:width', $photo['width']], ['property', 'og:image:height', $photo['height']]);
        }
        array_push($tags, ['property', 'og:image:alt', $alt], ['name', 'twitter:image', $image]);
    }
    return $tags;
}

/** Una línea de como máximo 160 caracteres. */
function summary(string $text): string
{
    $text = trim((string) preg_replace('/\s+/u', ' ', $text));
    return mb_strlen($text) > 160 ? rtrim(mb_substr($text, 0, 159)) . '…' : $text;
}

function site_settings(): array
{
    $settings = db()->query(
        'SELECT nombre_agencia, seo_titulo, seo_descripcion, hero_texto FROM settings WHERE id = 1'
    )->fetch() ?: [];
    $settings['nombre_agencia'] = ($settings['nombre_agencia'] ?? '') ?: DEFAULT_NAME;
    return $settings;
}

function profile_page(array $profile, array $config, string $html): string
{
    $agency = site_settings()['nombre_agencia'];
    $title = "{$profile['nombre']} | $agency";
    $description = summary($profile['descripcion']);
    if ($description === '') {
        $city = $profile['ciudad'] === '' ? '' : " en {$profile['ciudad']}";
        $description = summary("Perfil de {$profile['nombre']}$city. Cotiza con $agency.");
    }
    $path = "/modelo/{$profile['slug']}";
    return with_head($html, $title, head_tags(
        base_url($config),
        $path,
        'profile',
        $agency,
        $title,
        $description,
        profile_photo($profile['id']),
        "$path/og.jpg",
        $profile['nombre'],
    ));
}

/** Portada, catálogo, servicios... */
function static_page(string $path, array $config, string $html): string
{
    $settings = site_settings();
    $agency = $settings['nombre_agencia'];
    [$name, $description] = PAGES[$path];
    $title = $name === null ? ($settings['seo_titulo'] ?: $agency) : "$name | $agency";
    $description ??= $settings['seo_descripcion'] ?: summary($settings['hero_texto']) ?: $agency;
    return with_head($html, $title, head_tags(
        base_url($config),
        $path,
        'website',
        $agency,
        $title,
        $description,
        cover_photo(),
        '/portada.jpg',
        $agency,
    ));
}

/** [estado, página con sus etiquetas o null]. Una foto se envía y termina. */
function resolve_page(string $path, array $config, string $index): array
{
    if ($path === '/portada.jpg') {
        $photo = cover_photo();
        isset($photo['file']) && send_jpeg($photo);
        return [404, null];
    }
    if (isset(PAGES[$path])) {
        return [200, static_page($path, $config, (string) file_get_contents($index))];
    }
    if (!preg_match('#\A/modelo/([A-Za-z0-9-]{1,140})(?:/(og\.jpg)?)?\z#', $path, $match)) {
        return [404, null];
    }
    $query = db()->prepare('SELECT id, slug, nombre, ciudad, descripcion FROM talent WHERE slug = ? AND visible = 1');
    $query->execute([$match[1]]);
    $profile = $query->fetch();
    if (!$profile) {
        return [404, null];
    }
    if (isset($match[2])) {
        $photo = profile_photo($profile['id']);
        isset($photo['file']) && send_jpeg($photo);
        return [404, null];
    }
    return [200, profile_page($profile, $config, (string) file_get_contents($index))];
}

function serve(): void
{
    $path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    // La barra final no distingue páginas, salvo en la portada.
    $path = $path === '/' ? $path : (rtrim($path, '/') ?: '/');

    // index_html solo lo cambian las pruebas: en el hosting está junto a este archivo.
    $index = __DIR__ . '/index.html';
    $page = null;
    try {
        $config = config();
        $index = $config['index_html'] ?? $index;
        [$status, $page] = resolve_page($path, $config, $index);
    } catch (Throwable $e) {
        // El detalle solo va al registro; la aplicación mostrará su propio aviso.
        error_log(sprintf('%s: %s en %s:%d', $e::class, $e->getMessage(), $e->getFile(), $e->getLine()));
        // Las páginas fijas siguen existiendo sin base de datos (o antes de instalar).
        $status = isset(PAGES[$path]) ? 200 : 503;
    }

    $html = $page ?? @file_get_contents($index);
    if ($html === false || $html === '') {
        http_response_code(500);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'No se pudo cargar la página.';
        return;
    }
    if ($status === 404) {
        $html = with_head($html, null, [['name', 'robots', 'noindex']]);
    }
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');
    echo $html;
}

serve();
