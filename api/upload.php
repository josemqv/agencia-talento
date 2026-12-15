<?php
// Fotografías: subida, orden, principal y borrado. Contrato en docs/api.md.

// Antes que nada: aquí queda el aviso de PHP si descartó archivos al arrancar.
$startupWarning = error_get_last()['message'] ?? '';

// Archivos guardados que la base aún no registra. Un error fatal (tiempo o memoria)
// no pasa por catch; esta limpieza se registra la primera porque el manejador de
// errores termina con exit y ya no correrían las siguientes.
$pending = new ArrayObject();
register_shutdown_function(function () use ($pending): void {
    foreach ($pending as $path) {
        delete_upload($path);
    }
});

require __DIR__ . '/lib/content.php';
require __DIR__ . '/lib/images.php';

const TARGETS = ['talent', 'service', 'event', 'logo', 'hero'];
/** Tabla de los destinos con una sola imagen por fila. */
const SINGLE = ['service' => 'services', 'event' => 'events'];
/** Columna de settings de las imágenes del sitio. */
const SITE = ['logo' => 'logo', 'hero' => 'hero_imagen'];

/** Archivos de files[] (o files), sin los campos vacíos. */
function received_files(): array
{
    $field = $_FILES['files'] ?? null;
    if (!$field) {
        return [];
    }
    $files = [];
    foreach ((array) $field['error'] as $i => $error) {
        $name = ((array) $field['name'])[$i];
        $path = ((array) $field['tmp_name'])[$i];
        if (!is_int($error) || !is_string($name) || !is_string($path)) {
            fail('Envío de archivos no válido.', 422);
        }
        if ($error !== UPLOAD_ERR_NO_FILE) {
            $files[] = ['name' => mb_substr($name, 0, 100), 'path' => $path, 'error' => $error];
        }
    }
    return $files;
}

function check_upload(array $file): void
{
    $name = $file['name'];
    match ($file['error']) {
        UPLOAD_ERR_OK => is_uploaded_file($file['path']) || fail("$name: envío no válido.", 422),
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => fail("$name: supera el tamaño máximo (8 MB).", 413),
        UPLOAD_ERR_PARTIAL => fail("$name: no llegó completo. Inténtalo de nuevo.", 422),
        default => throw new RuntimeException("Error de subida {$file['error']} en PHP."),
    };
}

function upload_images(string $startupWarning, ArrayObject $pending): never
{
    // Con un cuerpo mayor que post_max_size, $_POST y $_FILES llegan vacíos.
    $limit = ini_bytes(ini_get('post_max_size'));
    if ($limit > 0 && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $limit) {
        fail('El envío es demasiado grande. Sube menos fotos a la vez o más ligeras.', 413);
    }
    // PHP descarta en silencio los que pasan de max_file_uploads.
    if (str_contains($startupWarning, 'Maximum number of allowable file uploads')) {
        fail('Demasiados archivos: sube como máximo ' . ini_get('max_file_uploads') . ' a la vez.', 422);
    }

    $target = $_POST['target'] ?? '';
    if (!in_array($target, TARGETS, true)) {
        fail('target: debe ser talent, service, event, logo o hero.', 422);
    }
    $id = 1;
    $folder = SINGLE[$target] ?? $target;
    if (!isset(SITE[$target])) {
        $id = valid_id($_POST['id'] ?? null);
        $row = find_row(SINGLE[$target] ?? 'talent', $id);
        if ($target === 'talent') {
            if (!valid_codigo($row['codigo'])) {
                fail('El código de este perfil no es válido para guardar fotos.', 422);
            }
            $folder = 'talent/' . $row['codigo'];
        }
    }

    $files = received_files();
    if (!$files) {
        fail('No se recibió ningún archivo.', 422);
    }
    if ($target !== 'talent' && count($files) !== 1) {
        fail('Sube una sola imagen.', 422);
    }
    array_map(check_upload(...), $files);

    // O se guardan todas o ninguna: lo que quede en $pending al salir se borra.
    protect_uploads(uploads_dir());
    foreach ($files as $file) {
        try {
            save_image(
                $file['path'],
                uploads_dir() . '/' . $folder,
                function (string $name) use ($pending, $folder): void {
                    $pending[] = "$folder/$name";
                }
            );
        } catch (ImageError $e) {
            fail($file['name'] . ': ' . $e->getMessage(), $e->getCode());
        }
    }
    $saved = $pending->getArrayCopy();
    $target === 'talent' ? add_photos($id, $saved) : replace_image($target, $id, $saved[0]);
    $pending->exchangeArray([]); // Ya confirmados en la base.
    match ($target) {
        'talent' => photo_list($id, 201),
        'service' => json_out(service_shape(find_row('services', $id)), 201),
        'event' => json_out(['visible' => (bool) ($event = find_row('events', $id))['visible']] + $event, 201),
        'logo', 'hero' => json_out(settings_read(), 201),
    };
}

/** Bloquea el perfil para que dos cambios a la vez no dejen dos principales. */
function lock_talent(int $id): void
{
    run('SELECT id FROM talent WHERE id = ? FOR UPDATE', [$id]);
}

function add_photos(int $talentId, array $paths): void
{
    db()->beginTransaction();
    // Si el perfil se borró entretanto, la clave foránea hace fallar la inserción.
    lock_talent($talentId);
    $current = run(
        'SELECT COALESCE(MAX(orden), 0) AS orden, COALESCE(MAX(principal), 0) AS principal FROM photos WHERE talent_id = ?',
        [$talentId]
    )->fetch();
    foreach ($paths as $i => $path) {
        insert_row('photos', [
            'talent_id' => $talentId,
            'archivo' => $path,
            'principal' => !$current['principal'] && $i === 0,
            'orden' => $current['orden'] + $i + 1,
        ]);
    }
    db()->commit();
}

/** Imagen de un servicio, un evento o el sitio: sustituye y borra la anterior. */
function replace_image(string $target, int $id, string $path): void
{
    [$table, $column] = isset(SITE[$target]) ? ['settings', SITE[$target]] : [SINGLE[$target], 'imagen'];
    db()->beginTransaction();
    $old = run("SELECT $column FROM $table WHERE id = ? FOR UPDATE", [$id])->fetchColumn();
    update_row($table, $id, [$column => $path]);
    db()->commit();
    delete_upload($old ?: null);
}

function photo_list(int $talentId, int $status = 200): never
{
    json_out(photos_of([$talentId])[$talentId] ?? [], $status);
}

function order_photos(): never
{
    $talentId = body()['talent_id'] ?? null;
    if (!is_int($talentId)) {
        fail('No encontrado.', 404);
    }
    find_row('talent', $talentId);
    $ids = id_list(body()['ids'] ?? null);

    db()->beginTransaction();
    $update = db()->prepare('UPDATE photos SET orden = ? WHERE id = ? AND talent_id = ?');
    foreach ($ids as $position => $id) {
        $update->execute([$position + 1, $id, $talentId]);
    }
    db()->commit();
    photo_list($talentId);
}

function set_primary(int $id): never
{
    $talentId = find_row('photos', $id)['talent_id'];
    // Una sola sentencia: nunca quedan cero ni dos principales.
    run('UPDATE photos SET principal = (id = ?) WHERE talent_id = ?', [$id, $talentId]);
    photo_list($talentId);
}

function delete_photo(int $id): never
{
    $photo = find_row('photos', $id);
    $talentId = $photo['talent_id'];
    db()->beginTransaction();
    lock_talent($talentId);
    run('DELETE FROM photos WHERE id = ?', [$id]);
    if (!run('SELECT COUNT(*) FROM photos WHERE talent_id = ? AND principal = 1', [$talentId])->fetchColumn()) {
        run('UPDATE photos SET principal = 1 WHERE talent_id = ? ORDER BY orden, id LIMIT 1', [$talentId]);
    }
    db()->commit();
    delete_upload($photo['archivo']);
    photo_list($talentId);
}

$action = query_string('action');
if (!in_array($action, ['', 'order', 'primary'], true)) {
    fail('Acción no encontrada.', 404);
}
$method = require_method(...($action === '' ? ['POST', 'DELETE'] : ['PUT']));
require_admin();

match (true) {
    $action === 'order' => order_photos(),
    $action === 'primary' => set_primary(valid_id($_GET['id'] ?? null)),
    $method === 'POST' => upload_images($startupWarning, $pending),
    default => delete_photo(valid_id($_GET['id'] ?? null)),
};
