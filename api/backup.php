<?php
// Copia de seguridad de los datos. Contrato en docs/api.md. Las fotos no van
// incluidas: están en uploads/ y se copian con las copias de seguridad del hosting.

require __DIR__ . '/lib/content.php';

/** Todo lo que se edita en el panel, en orden de dependencias. Sin usuarios ni contraseñas. */
const BACKUP_TABLES = ['categories', 'talent', 'talent_private', 'photos', 'services', 'events', 'settings', 'faqs'];

function sql_literal(mixed $value): string
{
    return match (true) {
        $value === null => 'NULL',
        is_int($value) => (string) $value,
        default => db()->quote((string) $value),
    };
}

function backup_sql(array $data): string
{
    $lines = [
        '-- Copia de seguridad del ' . gmdate('Y-m-d H:i') . ' UTC. Contiene datos personales.',
        '-- Al importarla en phpMyAdmin SUSTITUYE el contenido actual por el de esta copia.',
        '-- Antes debe estar importado schema.sql.',
        'SET NAMES utf8mb4;',
        "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';",
        'SET FOREIGN_KEY_CHECKS = 0;',
        'START TRANSACTION;',
    ];
    foreach ($data as $table => $rows) {
        $lines[] = "DELETE FROM $table;";
        foreach ($rows as $row) {
            $lines[] = "INSERT INTO $table (" . implode(', ', array_keys($row)) . ') VALUES ('
                . implode(', ', array_map(sql_literal(...), array_values($row))) . ');';
        }
    }
    array_push($lines, 'COMMIT;', 'SET FOREIGN_KEY_CHECKS = 1;', '');
    return implode("\n", $lines);
}

require_method('GET');
require_admin();
$format = query_string('formato') ?: 'json';
if (!in_array($format, ['json', 'sql'], true)) {
    fail('formato: debe ser json o sql.', 422);
}

// Una sola lectura coherente aunque alguien guarde cambios entre medias.
db()->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
$data = [];
foreach (BACKUP_TABLES as $table) {
    $data[$table] = db()->query("SELECT * FROM $table")->fetchAll();
}
db()->exec('COMMIT');

$output = $format === 'sql'
    ? backup_sql($data)
    : json_encode(
        ['version' => 1, 'fecha' => gmdate('c'), 'tablas' => $data],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR
    );
header('Content-Type: ' . ($format === 'sql' ? 'application/sql' : 'application/json') . '; charset=utf-8');
header('Content-Disposition: attachment; filename="respaldo-' . gmdate('Y-m-d-His') . ".$format\"");
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
echo $output;
