<?php
// Respuestas JSON, lectura del cuerpo y errores sin detalles hacia el cliente.

function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR
    );
    exit;
}

function fail(string $msg, int $status): never
{
    json_out(['error' => $msg], $status);
}

/** Cuerpo JSON de la petición ([] si viene vacío). No sirve para multipart. */
function body(): array
{
    static $body = null;
    if ($body === null) {
        $raw = trim((string) file_get_contents('php://input'));
        $body = $raw === '' ? [] : json_decode($raw, true);
        // Solo objetos: un array JSON ([1,2]) también se decodifica como array de PHP.
        if (!is_array($body) || ($raw !== '' && $raw[0] !== '{')) {
            fail('El cuerpo de la petición no es JSON válido.', 400);
        }
    }
    return $body;
}

// El detalle va al registro del servidor; el cliente solo recibe un 500 genérico.
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

set_error_handler(function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity) || $severity & (E_DEPRECATED | E_USER_DEPRECATED)) {
        return false; // Silenciados con @ y avisos de obsolescencia: comportamiento normal.
    }
    throw new ErrorException($message, 0, $severity, $file, $line);
});

set_exception_handler(function (Throwable $e): void {
    // Sin traza: sus argumentos podrían incluir contraseñas.
    error_log(sprintf('%s: %s en %s:%d', $e::class, $e->getMessage(), $e->getFile(), $e->getLine()));
    fail('Error interno del servidor.', 500);
});

register_shutdown_function(function (): void {
    $error = error_get_last();
    if ($error && $error['type'] & (E_ERROR | E_COMPILE_ERROR) && !headers_sent()) {
        fail('Error interno del servidor.', 500);
    }
});
