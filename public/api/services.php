<?php
// Servicios. Contrato en docs/api.md.

require __DIR__ . '/lib/content.php';

/** Campos presentes en el cuerpo, validados. */
function service_fields(bool $creating): array
{
    $body = body();
    $fields = [];
    if ($creating || array_key_exists('nombre', $body)) {
        $fields['nombre'] = text_value($body['nombre'] ?? '', 'Nombre', 120, true);
    }
    foreach (['descripcion' => ['Descripción', 5000], 'tarifa' => ['Tarifa', 80]] as $name => [$label, $max]) {
        if (array_key_exists($name, $body)) {
            $fields[$name] = text_value($body[$name], $label, $max);
        }
    }
    if (array_key_exists('inclusiones', $body)) {
        $items = $body['inclusiones'];
        if (!is_array($items) || !array_is_list($items) || count($items) > 12) {
            fail('Inclusiones: se esperaba una lista de como máximo 12 textos.', 422);
        }
        $items = array_map(fn ($item) => text_value($item, 'Inclusiones', 120, true), $items);
        $fields['inclusiones'] = json_encode($items, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    if (array_key_exists('visible', $body)) {
        $fields['visible'] = bool_value($body['visible'], 'Visible');
    }
    return $fields;
}

dispatch(
    'services',
    list: function (bool $admin): never {
        $where = $admin ? '' : 'WHERE visible = 1';
        $rows = db()->query("SELECT * FROM services $where ORDER BY orden, id")->fetchAll();
        $withRate = $admin || show_rates();
        json_out(array_map(fn (array $row) => service_shape($row, $withRate), $rows));
    },
    create: function (): never {
        $id = insert_row('services', service_fields(true) + ['orden' => next_order('services')]);
        json_out(service_shape(find_row('services', $id)), 201);
    },
    update: function (int $id): never {
        $current = find_row('services', $id);
        $fields = service_fields(false);
        // La imagen solo se sube por upload.php: aquí null la quita y lo demás se ignora.
        $removeImage = array_key_exists('imagen', body()) && body()['imagen'] === null;
        if ($removeImage) {
            $fields['imagen'] = null;
        }
        update_row('services', $id, $fields);
        if ($removeImage) {
            delete_upload($current['imagen']);
        }
        json_out(service_shape(find_row('services', $id)));
    },
    delete: function (int $id): never {
        $current = find_row('services', $id);
        run('DELETE FROM services WHERE id = ?', [$id]);
        delete_upload($current['imagen']);
        json_out(['ok' => true]);
    },
);
