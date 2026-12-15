<?php
// Lo común a las páginas públicas servidas con PHP: modelo.php, sitemap.php y robots.php.

require_once __DIR__ . '/db.php';

const DEFAULT_NAME = 'Agencia de talento'; // El mismo que src/components/site.ts.

/** Páginas públicas fijas: ruta => [título, descripción]. Los mismos textos que src/lib/seo.ts. */
const PAGES = [
    '/' => [null, null],
    '/catalogo' => ['Catálogo de talento', 'Modelos, edecanes y personal de protocolo. Filtra por categoría, ciudad, estatura e idiomas y arma tu casting.'],
    '/servicios' => ['Servicios para eventos', 'Edecanes, modelos, protocolo y activaciones de marca para eventos corporativos. Solicita tu cotización.'],
    '/agencia' => ['La agencia', 'Conoce la agencia: cómo seleccionamos al talento y los eventos en los que hemos trabajado.'],
    '/postulate' => ['Postúlate como modelo o edecán', 'Envía tus datos para formar parte del catálogo de la agencia.'],
    '/privacidad' => ['Política de privacidad', 'Cómo tratamos los datos personales.'],
    '/terminos' => ['Términos y condiciones', 'Condiciones de uso del sitio y de contratación.'],
];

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
