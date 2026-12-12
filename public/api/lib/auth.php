<?php
// Sesión de administrador, CSRF y límite de intentos.

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/db.php';

const SESSION_COOKIE = 'talento_sid';
const SESSION_TTL = 8 * 3600;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MINUTES = 15;

function is_https(): bool
{
    // La cabecera del proxy solo puede volver la cookie más estricta.
    return !in_array(strtolower($_SERVER['HTTPS'] ?? ''), ['', 'off'], true)
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function session_boot(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) SESSION_TTL);
    session_cache_limiter('');
    if ($dir = private_session_dir()) {
        session_save_path($dir);
        // Algunos sistemas solo limpian la carpeta por defecto.
        ini_set('session.gc_probability', '1');
        ini_set('session.gc_divisor', '100');
    }
    session_name(SESSION_COOKIE);
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/**
 * Carpeta de sesiones fuera de la raíz web (por defecto, junto a ella), para que
 * no se compartan con otros sitios del hosting. null si no se puede usar: en ese
 * caso vale la de PHP.
 */
function private_session_dir(): ?string
{
    $dir = config()['session_dir'] ?? dirname(__DIR__, 3) . '/.talento-sessions';
    $parent = @realpath(dirname($dir));
    if ($parent === false) {
        return null;
    }
    $normalize = fn (string $path) => strtolower(rtrim(str_replace('\\', '/', $path), '/')) . '/';
    $target = $normalize($parent . '/' . basename($dir));
    foreach ([$_SERVER['DOCUMENT_ROOT'] ?? '', dirname(__DIR__, 2)] as $root) {
        if ($root !== '' && ($real = realpath($root)) !== false && str_starts_with($target, $normalize($real))) {
            return null;
        }
    }
    // @: open_basedir puede impedir el acceso fuera de la raíz web. El segundo
    // is_dir cubre a otra petición que la haya creado entre medias.
    return (@is_dir($dir) || @mkdir($dir, 0700) || @is_dir($dir)) && @is_writable($dir) ? $dir : null;
}

/** Token de la sesión; la crea si hace falta. */
function csrf_token(): string
{
    session_boot();
    return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

/** 403 si la cabecera X-CSRF-Token no coincide con la de la sesión. */
function require_csrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (isset($_COOKIE[SESSION_COOKIE]) && $sent !== '') {
        session_boot();
        if (isset($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $sent)) {
            return;
        }
    }
    fail('Token de seguridad no válido. Recarga la página.', 403);
}

function is_admin(): bool
{
    // Un visitante sin cookie no genera sesión.
    if (!isset($_COOKIE[SESSION_COOKIE])) {
        return false;
    }
    session_boot();
    if (!isset($_SESSION['admin_id'], $_SESSION['admin_key'], $_SESSION['since'])) {
        return false;
    }
    // Duración máxima desde el acceso, haya o no actividad.
    if (time() - $_SESSION['since'] > SESSION_TTL) {
        return false;
    }
    // La sesión deja de valer si el administrador se borra o cambia su contraseña.
    $query = db()->prepare('SELECT password_hash FROM admins WHERE id = ?');
    $query->execute([$_SESSION['admin_id']]);
    $hash = $query->fetchColumn();
    return $hash !== false && hash_equals($_SESSION['admin_key'], hash('sha256', $hash));
}

/** 401 sin sesión; en escrituras, además, 403 sin token CSRF válido. */
function require_admin(): void
{
    if (!is_admin()) {
        fail('Inicia sesión para continuar.', 401);
    }
    if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD', 'OPTIONS'], true)) {
        require_csrf();
    }
}

/** Abre la sesión del administrador con identificador y token nuevos. */
function start_admin_session(int $id, string $passwordHash): void
{
    session_boot();
    session_regenerate_id(true);
    $_SESSION = ['admin_id' => $id, 'admin_key' => hash('sha256', $passwordHash), 'since' => time()];
}

/** Cierra la sesión y deja una anónima nueva. */
function end_admin_session(): void
{
    session_boot();
    session_regenerate_id(true);
    $_SESSION = [];
}

/**
 * Registra un intento desde esta IP y responde 429 si ya hubo demasiados.
 * Se inserta antes de contar para que peticiones simultáneas no se cuelen.
 */
function count_attempt(): void
{
    $pdo = db();
    $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL ' . ATTEMPT_WINDOW_MINUTES . ' MINUTE');
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $pdo->prepare('INSERT INTO login_attempts (ip) VALUES (?)')->execute([$ip]);
    $id = $pdo->lastInsertId();
    $query = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ?');
    $query->execute([$ip]);
    if ($query->fetchColumn() > MAX_ATTEMPTS) {
        // Un intento rechazado no alarga el bloqueo.
        $pdo->prepare('DELETE FROM login_attempts WHERE id = ?')->execute([$id]);
        header('Retry-After: ' . ATTEMPT_WINDOW_MINUTES * 60);
        fail('Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.', 429);
    }
}

function clear_attempts(): void
{
    db()->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$_SERVER['REMOTE_ADDR'] ?? '']);
}
