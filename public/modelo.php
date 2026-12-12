<?php
// Vista previa de /modelo/<slug> al compartir el enlace (WhatsApp, redes).
// Entrega el index.html compilado con el título, la descripción y la foto del
// perfil, y la foto en JPEG en /modelo/<slug>/og.jpg (WhatsApp no muestra de
// forma fiable las vistas previas en WebP). Solo lee datos públicos: un perfil
// oculto responde igual que uno que no existe.

require __DIR__ . '/api/lib/db.php';

ini_set('display_errors', '0');
ini_set('log_errors', '1');

const OG_MAX_SIDE = 1200;
const DEFAULT_NAME = 'Agencia de talento'; // El mismo que src/components/site.ts.

function escape(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
}

/**
 * Origen para las direcciones absolutas: base_url de config.php o, si falta, la
 * cabecera Host solo si tiene forma de dominio. null si no hay ninguno fiable.
 */
function base_url(array $config): ?string
{
    $base = rtrim(trim((string) ($config['base_url'] ?? '')), '/');
    if (preg_match('#\Ahttps?://[A-Za-z0-9.-]+(:\d{1,5})?\z#', $base)) {
        return $base;
    }
    if ($base !== '') {
        error_log('base_url de config.php no es válida (ejemplo: https://tudominio.com).');
    }
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if (!preg_match('#\A[A-Za-z0-9.-]{1,253}(:\d{1,5})?\z#', $host)) {
        return null;
    }
    return (is_https() ? 'https://' : 'http://') . $host;
}

/**
 * Foto principal del perfil, siempre dentro de uploads/, con el tamaño que
 * tendrá su versión JPEG. null si no hay una utilizable.
 */
function preview_photo(int $talentId): ?array
{
    $query = db()->prepare(
        'SELECT id, archivo FROM photos WHERE talent_id = ? ORDER BY principal DESC, orden, id LIMIT 1'
    );
    $query->execute([$talentId]);
    $photo = $query->fetch();
    $root = realpath(uploads_dir());
    if (!$photo || $root === false) {
        return null;
    }
    $file = realpath($root . '/' . $photo['archivo']);
    if ($file === false || !str_starts_with($file, $root . DIRECTORY_SEPARATOR) || !is_file($file)) {
        return null;
    }
    [$width, $height, $type] = @getimagesize($file) ?: [0, 0, 0];
    if ($type !== IMAGETYPE_WEBP || $width < 1 || $height < 1) {
        return null;
    }
    $scale = min(1, OG_MAX_SIDE / max($width, $height));
    return [
        'id' => $photo['id'],
        'file' => $file,
        'source' => [$width, $height],
        'width' => max(1, (int) round($width * $scale)),
        'height' => max(1, (int) round($height * $scale)),
    ];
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
        $lines .= sprintf("  <meta %s=\"%s\" content=\"%s\" />\n  ", $attribute, $key, escape((string) $value));
    }
    $end = strpos($html, '</head>');
    return $end === false ? $html : substr_replace($html, $lines, $end, 0);
}

function profile_page(array $profile, array $config, string $html): string
{
    $agency = db()->query('SELECT nombre_agencia FROM settings WHERE id = 1')->fetchColumn() ?: DEFAULT_NAME;
    $title = "{$profile['nombre']} | $agency";
    $description = trim((string) preg_replace('/\s+/u', ' ', $profile['descripcion']));
    if ($description === '') {
        $city = $profile['ciudad'] === '' ? '' : " en {$profile['ciudad']}";
        $description = "Perfil de {$profile['nombre']}$city. Cotiza con $agency.";
    }
    if (mb_strlen($description) > 160) {
        $description = rtrim(mb_substr($description, 0, 159)) . '…';
    }

    $base = base_url($config);
    $photo = $base === null ? null : preview_photo($profile['id']);
    $tags = [
        ['name', 'description', $description],
        ['property', 'og:type', 'website'],
        ['property', 'og:site_name', $agency],
        ['property', 'og:title', $title],
        ['property', 'og:description', $description],
        ['name', 'twitter:card', $photo ? 'summary_large_image' : 'summary'],
    ];
    if ($base !== null) {
        $url = "$base/modelo/{$profile['slug']}";
        $tags[] = ['property', 'og:url', $url];
        if ($photo) {
            array_push(
                $tags,
                // ?v= cambia con la foto principal para que no se quede la anterior en caché.
                ['property', 'og:image', "$url/og.jpg?v={$photo['id']}"],
                ['property', 'og:image:type', 'image/jpeg'],
                ['property', 'og:image:width', $photo['width']],
                ['property', 'og:image:height', $photo['height']],
                ['property', 'og:image:alt', $profile['nombre']],
            );
        }
    }
    return with_head($html, $title, $tags);
}

function serve(): void
{
    $path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    preg_match('#\A/modelo/([A-Za-z0-9-]{1,140})(?:/(og\.jpg)?)?\z#', $path, $match);
    $slug = $match[1] ?? null;
    $wantsImage = isset($match[2]);

    // index_html solo lo cambian las pruebas: en el hosting está junto a este archivo.
    $index = __DIR__ . '/index.html';
    $profile = false;
    $page = null;
    try {
        $config = config();
        $index = $config['index_html'] ?? $index;
        if ($slug !== null) {
            $query = db()->prepare(
                'SELECT id, slug, nombre, ciudad, descripcion FROM talent WHERE slug = ? AND visible = 1'
            );
            $query->execute([$slug]);
            $profile = $query->fetch();
        }
        if ($profile && $wantsImage) {
            $photo = preview_photo($profile['id']);
            if ($photo) {
                send_jpeg($photo);
            }
        } elseif ($profile) {
            $page = profile_page($profile, $config, (string) file_get_contents($index));
        }
        $status = $page === null ? 404 : 200;
    } catch (Throwable $e) {
        // El detalle solo va al registro; la aplicación mostrará su propio aviso.
        error_log(sprintf('%s: %s en %s:%d', $e::class, $e->getMessage(), $e->getFile(), $e->getLine()));
        $status = 503;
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
