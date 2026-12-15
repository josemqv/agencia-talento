<?php
// Router para `php -S` en desarrollo: sirve /api y /uploads desde public/, y
// las páginas públicas con modelo.php (como el .htaccess del hosting).
// Deniega api/config.php, api/lib/, archivos ocultos y PHP dentro de uploads/.

function deny(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
}

$path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

// Windows ignora puntos y espacios finales, admite nombres cortos (~) y trata
// <>"*?| como comodines: se rechazan.
if (preg_match('#[\\\\~:\x00<>"*?|]|[. ](/|$)|/\.#', $path)) {
    deny(404, 'No encontrado.');
    return true;
}

if ($path === '/sitemap.xml' || $path === '/robots.txt') {
    require __DIR__ . '/../public/' . basename($path, strrchr($path, '.')) . '.php';
    return true;
}
if (
    str_starts_with($path, '/modelo/')
    || preg_match('#^/((catalogo|servicios|agencia|postulate|privacidad|terminos)/?|portada\.jpg)?$#', $path)
) {
    require __DIR__ . '/../public/modelo.php';
    return true;
}

$public = realpath(__DIR__ . '/../public');
$file = realpath($public . $path);
if ($public === false || $file === false || !is_file($file)) {
    deny(404, 'No encontrado.');
    return true;
}

// Se decide sobre la ruta real y en minúsculas: el disco puede no distinguirlas.
$relative = strtolower(str_replace('\\', '/', substr($file, strlen($public) + 1)));
$isApi = str_starts_with($relative, 'api/');
$isUpload = str_starts_with($relative, 'uploads/');

if (!$isApi && !$isUpload) {
    deny(404, 'No encontrado.');
    return true;
}
if (
    str_starts_with($relative, 'api/lib/')
    || str_starts_with($relative, 'api/config.')
    || ($isUpload && preg_match('#\.(php\d?|phtml|phar)$#', $relative))
) {
    deny(403, 'Acceso denegado.');
    return true;
}

return false; // El servidor de PHP entrega o ejecuta el archivo.
