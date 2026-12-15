<?php
// Categorías. Contrato en docs/api.md.

require __DIR__ . '/lib/content.php';

function category_shape(array $row): array
{
    $row['visible'] = (bool) $row['visible'];
    return $row;
}

/** Campos presentes en el cuerpo, validados. */
function category_fields(bool $creating): array
{
    $body = body();
    $fields = [];
    if ($creating || array_key_exists('nombre', $body)) {
        $fields['nombre'] = text_value($body['nombre'] ?? '', 'Nombre', 80, true);
    }
    if (array_key_exists('visible', $body)) {
        $fields['visible'] = bool_value($body['visible'], 'Visible');
    }
    return $fields;
}

function duplicate_name(PDOException $e): never
{
    if (is_duplicate($e, 'uq_categories_nombre')) {
        fail('Ya existe una categoría con ese nombre.', 409);
    }
    throw $e;
}

dispatch(
    'categories',
    list: function (bool $admin): never {
        $where = $admin ? '' : 'WHERE visible = 1';
        $rows = db()->query("SELECT * FROM categories $where ORDER BY orden, id")->fetchAll();
        json_out(array_map(category_shape(...), $rows));
    },
    create: function (): never {
        $fields = category_fields(true);
        try {
            $id = retry_on_slug('categories', function () use ($fields): int {
                $fields['orden'] = next_order('categories');
                return insert_with_slug('categories', $fields['nombre'], 'categoria', $fields);
            });
        } catch (PDOException $e) {
            duplicate_name($e);
        }
        json_out(category_shape(find_row('categories', $id)), 201);
    },
    update: function (int $id): never {
        find_row('categories', $id);
        try {
            update_row('categories', $id, category_fields(false));
        } catch (PDOException $e) {
            duplicate_name($e);
        }
        json_out(category_shape(find_row('categories', $id)));
    },
    delete: function (int $id): never {
        find_row('categories', $id);
        try {
            run('DELETE FROM categories WHERE id = ?', [$id]);
        } catch (PDOException $e) {
            // 1451: la clave foránea de talent.categoria_id lo impide.
            if (($e->errorInfo[1] ?? 0) === 1451) {
                fail('No se puede borrar: hay talento en esta categoría.', 409);
            }
            throw $e;
        }
        json_out(['ok' => true]);
    },
);
