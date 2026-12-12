<?php
// Eventos realizados (galería). Contrato en docs/api.md.

require __DIR__ . '/lib/content.php';

/** Campos presentes en el cuerpo, validados. */
function event_fields(bool $creating): array
{
    $body = body();
    $fields = [];
    if ($creating || array_key_exists('nombre', $body)) {
        $fields['nombre'] = text_value($body['nombre'] ?? '', 'Nombre', 120, true);
    }
    if (array_key_exists('visible', $body)) {
        $fields['visible'] = bool_value($body['visible'], 'Visible');
    }
    return $fields;
}

function event_shape(array $row): array
{
    $row['visible'] = (bool) $row['visible'];
    return $row;
}

dispatch(
    'events',
    list: function (bool $admin): never {
        $where = $admin ? '' : 'WHERE visible = 1 AND imagen IS NOT NULL';
        $rows = db()->query("SELECT * FROM events $where ORDER BY orden, id")->fetchAll();
        json_out(array_map(event_shape(...), $rows));
    },
    create: function (): never {
        $id = insert_row('events', event_fields(true) + ['orden' => next_order('events')]);
        json_out(event_shape(find_row('events', $id)), 201);
    },
    update: function (int $id): never {
        find_row('events', $id);
        update_row('events', $id, event_fields(false));
        json_out(event_shape(find_row('events', $id)));
    },
    delete: function (int $id): never {
        $current = find_row('events', $id);
        run('DELETE FROM events WHERE id = ?', [$id]);
        delete_upload($current['imagen']);
        json_out(['ok' => true]);
    },
);
