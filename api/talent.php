<?php
// Talento. Contrato en docs/api.md.

require __DIR__ . '/lib/content.php';

/**
 * Perfiles en la forma de Talent. Solo la vista de administración consulta
 * talent_private: las respuestas públicas no pueden llevar contacto.
 */
function talent_list(bool $admin, array $where = [], array $params = [], ?bool $withRate = null): array
{
    $columns = 't.id, t.codigo, t.slug, t.nombre, t.categoria_id, t.ciudad, t.estatura, t.descripcion, t.tarifa,'
        . ' t.provincia, t.idiomas, t.medidas, t.genero, t.talla, t.calzado, t.ojos, t.cabello,'
        . ' t.especialidades, t.experiencia, t.viaja, t.destacado, t.visible, t.orden';
    $from = 'talent t';
    if ($admin) {
        $columns .= ", COALESCE(p.telefono, '') AS telefono, COALESCE(p.email, '') AS email";
        $from .= ' LEFT JOIN talent_private p ON p.talent_id = t.id';
    } else {
        $where[] = 't.visible = 1';
    }
    $condition = $where ? 'WHERE ' . implode(' AND ', $where) : '';
    $rows = run("SELECT $columns FROM $from $condition ORDER BY t.orden, t.id", $params)->fetchAll();

    $photos = photos_of(array_column($rows, 'id'));
    $withRate ??= $admin || show_rates();
    return array_map(function (array $row) use ($admin, $photos, $withRate): array {
        foreach (['visible', 'viaja', 'destacado'] as $flag) {
            $row[$flag] = (bool) $row[$flag];
        }
        $row['fotos'] = $photos[$row['id']] ?? [];
        if ($admin) {
            $row['contacto'] = ['telefono' => $row['telefono'], 'email' => $row['email']];
            unset($row['telefono'], $row['email']);
        }
        if (!$withRate) {
            unset($row['tarifa']);
        }
        return $row;
    }, $rows);
}

/** Forma de administración de un perfil: la respuesta de las escrituras. */
function talent_saved(int $id, int $status = 200): never
{
    json_out(talent_list(true, ['t.id = ?'], [$id])[0], $status);
}

function get_talent(bool $admin): never
{
    $where = [];
    $params = [];
    if (isset($_GET['categoria'])) {
        // Desconocida u oculta: sin resultados.
        $where[] = 't.categoria_id IN (SELECT id FROM categories WHERE slug = ? AND visible = 1)';
        $params[] = query_string('categoria');
    }
    if (!isset($_GET['slug'])) {
        json_out(talent_list($admin, $where, $params));
    }
    $where[] = 't.slug = ?';
    $params[] = query_string('slug');
    json_out(talent_list($admin, $where, $params)[0] ?? fail('No encontrado.', 404));
}

/** Campos de la tabla talent presentes en el cuerpo, validados. */
function talent_fields(bool $creating): array
{
    $body = body();
    $fields = [];
    if ($creating || array_key_exists('nombre', $body)) {
        $fields['nombre'] = text_value($body['nombre'] ?? '', 'Nombre', 120, true);
    }
    $texts = ['ciudad' => ['Ciudad', 80], 'descripcion' => ['Descripción', 5000], 'tarifa' => ['Tarifa', 80],
        'provincia' => ['Provincia', 40], 'idiomas' => ['Idiomas', 120], 'medidas' => ['Medidas', 80],
        'genero' => ['Género', 20], 'talla' => ['Talla', 20], 'calzado' => ['Calzado', 20], 'ojos' => ['Ojos', 40],
        'cabello' => ['Cabello', 40], 'especialidades' => ['Especialidades', 255], 'experiencia' => ['Experiencia', 5000]];
    foreach ($texts as $name => [$label, $max]) {
        if (array_key_exists($name, $body)) {
            $fields[$name] = text_value($body[$name], $label, $max);
        }
    }
    if (array_key_exists('estatura', $body)) {
        $height = $body['estatura'];
        if ($height !== null && (!is_int($height) || $height < 50 || $height > 250)) {
            fail('Estatura: un número entero en centímetros, entre 50 y 250.', 422);
        }
        $fields['estatura'] = $height;
    }
    if (array_key_exists('categoria_id', $body)) {
        $category = $body['categoria_id'];
        if (
            $category !== null
            && (!is_int($category) || !run('SELECT 1 FROM categories WHERE id = ?', [$category])->fetchColumn())
        ) {
            fail('Categoría: no existe.', 422);
        }
        $fields['categoria_id'] = $category;
    }
    foreach (['visible' => 'Visible', 'viaja' => 'Disponible para viajar', 'destacado' => 'Destacado'] as $name => $label) {
        if (array_key_exists($name, $body)) {
            $fields[$name] = bool_value($body[$name], $label);
        }
    }
    return $fields;
}

/** Claves de contacto enviadas, validadas: las omitidas se conservan. */
function contact_fields(): array
{
    if (!array_key_exists('contacto', body())) {
        return [];
    }
    $contact = body()['contacto'];
    if (!is_array($contact) || ($contact && array_is_list($contact))) {
        fail('Contacto: no válido.', 422);
    }
    $fields = [];
    if (array_key_exists('telefono', $contact)) {
        $fields['telefono'] = text_value($contact['telefono'], 'Teléfono', 40);
    }
    if (array_key_exists('email', $contact)) {
        $fields['email'] = email_value($contact['email'], 'Correo de contacto');
    }
    return $fields;
}

function save_contact(int $id, array $contact): void
{
    if (!$contact) {
        return;
    }
    $columns = array_keys($contact);
    $update = implode(', ', array_map(fn ($column) => "$column = VALUES($column)", $columns));
    run(
        'INSERT INTO talent_private (talent_id, ' . implode(', ', $columns) . ') VALUES (?'
            . str_repeat(', ?', count($columns)) . ") ON DUPLICATE KEY UPDATE $update",
        [$id, ...array_values($contact)]
    );
}

dispatch(
    'talent',
    list: get_talent(...),
    create: function (): never {
        $codigo = body()['codigo'] ?? null;
        if (!valid_codigo($codigo)) {
            fail('Código: de 1 a 40 letras sin tildes, números, guiones o guiones bajos.', 422);
        }
        $fields = ['codigo' => $codigo] + talent_fields(true);
        $contact = contact_fields();

        try {
            $id = retry_on_slug('talent', function () use ($fields, $contact): int {
                $fields['orden'] = next_order('talent');
                $id = insert_with_slug('talent', $fields['nombre'], 'perfil', $fields);
                save_contact($id, $contact);
                return $id;
            });
        } catch (PDOException $e) {
            if (is_duplicate($e, 'uq_talent_codigo')) {
                fail('Ya existe un perfil con ese código.', 409);
            }
            throw $e;
        }
        talent_saved($id, 201);
    },
    update: function (int $id): never {
        $current = find_row('talent', $id);
        if (array_key_exists('codigo', body()) && body()['codigo'] !== $current['codigo']) {
            fail('El código no se puede cambiar.', 422);
        }
        $fields = talent_fields(false);
        $contact = contact_fields();

        db()->beginTransaction();
        update_row('talent', $id, $fields);
        save_contact($id, $contact);
        db()->commit();
        talent_saved($id);
    },
    delete: function (int $id): never {
        find_row('talent', $id);
        // Se borra lo que dice la base, no una carpeta deducida del código.
        $files = run('SELECT archivo FROM photos WHERE talent_id = ?', [$id])->fetchAll(PDO::FETCH_COLUMN);
        run('DELETE FROM talent WHERE id = ?', [$id]); // Fotos y contacto, en cascada.
        array_map(delete_upload(...), $files);
        json_out(['ok' => true]);
    },
);
