<?php
// Lo común a categories, services, settings, talent y upload: rutas, validación,
// orden, slugs, archivos subidos y la forma de las respuestas compartidas.

require_once __DIR__ . '/auth.php';

/* Petición */

function query_string(string $name): string
{
    $value = $_GET[$name] ?? '';
    return is_string($value) ? $value : '';
}

/** Devuelve el método de la petición o responde 405 con los admitidos. */
function require_method(string ...$methods): string
{
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        fail('Método no permitido.', 405);
    }
    return $method;
}

/** Id numérico positivo, o 404. */
function valid_id(mixed $value): int
{
    if (!is_string($value) || !ctype_digit($value) || (int) $value < 1) {
        fail('No encontrado.', 404);
    }
    return (int) $value;
}

/** true con ?admin=1; sin sesión responde 401. */
function admin_view(): bool
{
    if (query_string('admin') !== '1') {
        return false;
    }
    require_admin();
    return true;
}

/**
 * Rutas de categories, services y talent. $list recibe si es la vista de
 * administración; $update y $delete, el id.
 */
function dispatch(string $table, callable $list, callable $create, callable $update, callable $delete): never
{
    $action = query_string('action');
    if ($action === 'reorder') {
        require_method('PUT');
        require_admin();
        reorder($table);
    }
    if ($action !== '') {
        fail('Acción no encontrada.', 404);
    }
    $method = require_method('GET', 'POST', 'PUT', 'DELETE');
    if ($method === 'GET') {
        $list(admin_view());
    }
    require_admin();
    if ($method === 'POST') {
        $create();
    }
    $id = valid_id($_GET['id'] ?? null);
    $method === 'PUT' ? $update($id) : $delete($id);
}

/* Validación */

/** Texto recortado de como máximo $max caracteres; con $required, no vacío. */
function text_value(mixed $value, string $label, int $max, bool $required = false): string
{
    if (!is_string($value)) {
        fail("$label: se esperaba un texto.", 422);
    }
    $value = trim($value);
    if ($required && $value === '') {
        fail("$label: es obligatorio.", 422);
    }
    if (mb_strlen($value) > $max) {
        fail("$label: admite como máximo $max caracteres.", 422);
    }
    return $value;
}

function bool_value(mixed $value, string $label): bool
{
    if (!is_bool($value)) {
        fail("$label: se esperaba verdadero o falso.", 422);
    }
    return $value;
}

function email_value(mixed $value, string $label): string
{
    $value = text_value($value, $label, 190);
    if ($value !== '' && filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
        fail("$label: no es un correo válido.", 422);
    }
    return $value;
}

/** Lista de enteros positivos, o 422. */
function id_list(mixed $value): array
{
    if (!is_array($value) || !array_is_list($value)) {
        fail('ids: se esperaba una lista de números.', 422);
    }
    foreach ($value as $id) {
        if (!is_int($id) || $id < 1) {
            fail('ids: se esperaba una lista de números.', 422);
        }
    }
    return $value;
}

/* Base de datos. Los nombres de tabla y columna vienen siempre del código. */

/** Ejecuta una consulta preparada. */
function run(string $sql, array $params = []): PDOStatement
{
    $query = db()->prepare($sql);
    $query->execute($params);
    return $query;
}

function find_row(string $table, int $id): array
{
    $row = run("SELECT * FROM $table WHERE id = ?", [$id])->fetch();
    return $row ?: fail('No encontrado.', 404);
}

/** Booleanos como 0/1: PDO convertiría false en ''. */
function sql_params(array $fields): array
{
    return array_map(fn ($value) => is_bool($value) ? (int) $value : $value, array_values($fields));
}

function insert_row(string $table, array $fields): int
{
    $columns = implode(', ', array_keys($fields));
    $marks = implode(', ', array_fill(0, count($fields), '?'));
    run("INSERT INTO $table ($columns) VALUES ($marks)", sql_params($fields));
    return (int) db()->lastInsertId();
}

function update_row(string $table, int $id, array $fields): void
{
    if (!$fields) {
        return;
    }
    $set = implode(', ', array_map(fn ($column) => "$column = ?", array_keys($fields)));
    run("UPDATE $table SET $set WHERE id = ?", [...sql_params($fields), $id]);
}

function next_order(string $table): int
{
    return (int) db()->query("SELECT COALESCE(MAX(orden), 0) + 1 FROM $table")->fetchColumn();
}

/** orden = posición en `ids`; los ids inexistentes se ignoran. */
function reorder(string $table): never
{
    $ids = id_list(body()['ids'] ?? null);
    db()->beginTransaction();
    $update = db()->prepare("UPDATE $table SET orden = ? WHERE id = ?");
    foreach ($ids as $position => $id) {
        $update->execute([$position + 1, $id]);
    }
    db()->commit();
    json_out(['ok' => true]);
}

/** true si el error es por repetir la clave única $key (nombre del índice). */
function is_duplicate(PDOException $e, string $key): bool
{
    // Al final del mensaje, para que el valor repetido no cuente. MariaDB nombra
    // el índice 'uq_x'; MySQL 8, 'tabla.uq_x'.
    return ($e->errorInfo[1] ?? 0) === 1062
        && preg_match("/'(\\w+\\.)?" . preg_quote($key, '/') . "'$/", $e->getMessage()) === 1;
}

/* Slugs (scripts/seed-from-assets.ts aplica la misma regla) */

/** Minúsculas, sin tildes ni ñ, separados por '-'. */
function slugify(string $text, string $fallback): string
{
    $text = strtr(mb_strtolower($text, 'UTF-8'), [
        'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'ã' => 'a', 'å' => 'a',
        'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e',
        'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i',
        'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'õ' => 'o', 'ø' => 'o',
        'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u',
        'ñ' => 'n', 'ç' => 'c', 'ý' => 'y', 'ÿ' => 'y', 'ß' => 'ss', 'æ' => 'ae', 'œ' => 'oe',
    ]);
    $text = preg_replace('/\p{Mn}+/u', '', $text); // Tildes sueltas (texto descompuesto).
    $slug = trim(preg_replace('/[^a-z0-9]+/', '-', $text), '-');
    return rtrim(substr($slug, 0, 90), '-') ?: $fallback;
}

/** Inserta con un slug libre derivado de $name (-2, -3...). Llamar dentro de retry_on_slug(). */
function insert_with_slug(string $table, string $name, string $fallback, array $fields): int
{
    $base = slugify($name, $fallback);
    $taken = array_flip(
        run("SELECT slug FROM $table WHERE slug = ? OR slug LIKE ?", [$base, "$base-%"])->fetchAll(PDO::FETCH_COLUMN)
    );
    for ($slug = $base, $n = 2; isset($taken[$slug]); $n++) {
        $slug = "$base-$n";
    }
    return insert_row($table, ['slug' => $slug] + $fields);
}

/**
 * Ejecuta $work en una transacción y la repite entera si otra petición tomó el
 * mismo slug: dentro de la misma no se vería la fila nueva.
 */
function retry_on_slug(string $table, callable $work): mixed
{
    for ($try = 1; ; $try++) {
        db()->beginTransaction();
        try {
            $result = $work();
            db()->commit();
            return $result;
        } catch (PDOException $e) {
            db()->rollBack();
            // 1020 y 1213: MariaDB detectó el cruce antes de llegar a la clave única.
            $crossed = is_duplicate($e, "uq_{$table}_slug") || in_array($e->errorInfo[1] ?? 0, [1020, 1213], true);
            if ($try >= 3 || !$crossed) {
                throw $e;
            }
        }
    }
}

/* Archivos subidos */

/** Borra un archivo guardado en la base. Nunca toca nada fuera de uploads/. */
function delete_upload(?string $relative): void
{
    $root = realpath(uploads_dir());
    if ($relative === null || $relative === '' || $root === false) {
        return;
    }
    $file = realpath($root . '/' . $relative);
    if (
        $file === false || !is_file($file) || basename($file) === '.htaccess'
        || !str_starts_with($file, $root . DIRECTORY_SEPARATOR)
    ) {
        return;
    }
    if (!@unlink($file)) {
        error_log("No se pudo borrar el archivo subido: $relative");
    }
}

/* Formas de respuesta compartidas */

/** true si las tarifas son públicas. */
function show_rates(): bool
{
    return (bool) db()->query('SELECT mostrar_tarifas FROM settings WHERE id = 1')->fetchColumn();
}

function service_shape(array $row, bool $withRate = true): array
{
    $row['visible'] = (bool) $row['visible'];
    $row['inclusiones'] = json_decode($row['inclusiones'], true) ?: [];
    if (!$withRate) {
        unset($row['tarifa']);
    }
    return $row;
}

/** Forma de Settings (src/lib/types.ts). */
function settings_read(): array
{
    $settings = db()->query('SELECT * FROM settings WHERE id = 1')->fetch();
    unset($settings['id']);
    $settings['mostrar_tarifas'] = (bool) $settings['mostrar_tarifas'];
    $settings['metricas'] = json_decode($settings['metricas'], true) ?: [];
    $settings['faqs'] = db()->query('SELECT id, pregunta, respuesta, orden FROM faqs ORDER BY orden, id')->fetchAll();
    return $settings;
}

/** El codigo nombra la carpeta de fotos: nada que permita salir de ella. */
function valid_codigo(mixed $value): bool
{
    return is_string($value) && preg_match('/\A[A-Za-z0-9_-]{1,40}\z/', $value) === 1;
}

/** Fotos de cada talento, por `orden`: [talent_id => Photo[]]. */
function photos_of(array $talentIds): array
{
    if (!$talentIds) {
        return [];
    }
    $marks = implode(', ', array_fill(0, count($talentIds), '?'));
    $rows = run(
        "SELECT id, talent_id, archivo, principal, orden FROM photos WHERE talent_id IN ($marks) ORDER BY orden, id",
        $talentIds
    );
    $photos = [];
    foreach ($rows as $row) {
        $row['principal'] = (bool) $row['principal'];
        $photos[$row['talent_id']][] = $row;
    }
    return $photos;
}
