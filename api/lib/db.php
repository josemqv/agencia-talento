<?php
// Configuración y conexión a la base de datos.

/** Contenido de config.php. */
function config(): array
{
    static $config = null;
    if ($config === null) {
        // APP_CONFIG solo se admite con `php -S` (pruebas), nunca en el hosting.
        $file = (PHP_SAPI === 'cli-server' ? getenv('APP_CONFIG') : false) ?: dirname(__DIR__) . '/config.php';
        if (!is_file($file)) {
            throw new RuntimeException('Falta api/config.php (copia config.example.php).');
        }
        $config = require $file;
    }
    return $config;
}

function is_https(): bool
{
    // La cabecera del proxy solo puede volver más estrictas la cookie y los enlaces.
    return !in_array(strtolower($_SERVER['HTTPS'] ?? ''), ['', 'off'], true)
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

/** Carpeta donde se guardan las fotos; las rutas de la base son relativas a ella. */
function uploads_dir(): string
{
    return config()['uploads_dir'] ?? dirname(__DIR__, 2) . '/uploads';
}

// Fallos al conectar que se resuelven solos en cuanto termina otra petición: el hosting
// limita las conexiones simultáneas y rechaza las que sobran (2002 si corta el propio
// sistema; 1040, 1203 y 1226 si lo hace la base de datos).
const TRANSIENT_CONNECT_ERRORS = [2002, 1040, 1203, 1226];
const CONNECT_RETRY_SECONDS = 5;

/** Abre la conexión; si el hosting está al límite, espera su turno unos segundos. */
function connect(array $c): PDO
{
    $deadline = microtime(true) + CONNECT_RETRY_SECONDS;
    for ($wait = 40; ; $wait = min($wait * 2, 400)) {
        try {
            return new PDO(
                sprintf(
                    'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
                    $c['db_host'],
                    $c['db_port'] ?? 3306,
                    $c['db_name']
                ),
                $c['db_user'],
                $c['db_pass'],
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ]
            );
        } catch (PDOException $e) {
            if (!in_array($e->getCode(), TRANSIENT_CONNECT_ERRORS, false) || microtime(true) >= $deadline) {
                throw $e;
            }
            // Con azar, para que las que esperan no vuelvan todas a la vez.
            usleep(random_int(intdiv($wait, 2), $wait) * 1000);
        }
    }
}

function db(): PDO
{
    static $pdo = null;
    return $pdo ??= connect(config());
}
