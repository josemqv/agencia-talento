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

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        $pdo = new PDO(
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
    }
    return $pdo;
}
