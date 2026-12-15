<?php
// Ajustes del sitio y preguntas frecuentes. Contrato en docs/api.md.

require __DIR__ . '/lib/content.php';

const TEXT_SETTINGS = [
    'nombre_agencia' => ['Nombre de la agencia', 120],
    'whatsapp' => ['WhatsApp', 30],
    'correo' => ['Correo', 190],
    'telefono' => ['Teléfono', 30],
    'direccion' => ['Dirección', 190],
    'instagram' => ['Instagram', 255],
    'facebook' => ['Facebook', 255],
    'tiktok' => ['TikTok', 255],
    'hero_titulo' => ['Título de portada', 160],
    'hero_texto' => ['Texto de portada', 5000],
    'sobre_texto' => ['Sobre la agencia', 5000],
    'sectores' => ['Sectores atendidos', 500],
    'privacidad' => ['Política de privacidad', 60000],
    'terminos' => ['Términos y condiciones', 60000],
    'seo_titulo' => ['Título para buscadores', 70],
    'seo_descripcion' => ['Descripción para buscadores', 200],
    'ga4_id' => ['Google Analytics', 20],
    'pixel_id' => ['Meta Pixel', 20],
];

function setting_value(string $name, mixed $value): string
{
    [$label, $max] = TEXT_SETTINGS[$name];
    if ($name === 'correo') {
        return email_value($value, $label);
    }
    $value = text_value($value, $label, $max);
    if ($value === '') {
        return '';
    }
    if (($name === 'whatsapp' || $name === 'telefono') && !preg_match('/\A[0-9 +()\-]+\z/', $value)) {
        fail("$label: solo dígitos, espacios y + ( ) -.", 422);
    }
    if (
        in_array($name, ['instagram', 'facebook', 'tiktok'], true)
        && (!preg_match('#\Ahttps?://[^\s<>"\\\\]+\z#iu', $value) || !parse_url($value, PHP_URL_HOST))
    ) {
        fail("$label: escribe la dirección completa, con http:// o https://.", 422);
    }
    // Estos dos acaban en la dirección de un script: solo su forma exacta.
    if ($name === 'ga4_id') {
        $value = strtoupper($value);
        if (!preg_match('/\A(G|GTM)-[A-Z0-9]{4,15}\z/', $value)) {
            fail("$label: escribe un identificador como G-XXXXXXXXXX o GTM-XXXXXXX.", 422);
        }
    }
    if ($name === 'pixel_id' && !preg_match('/\A[0-9]{5,20}\z/', $value)) {
        fail("$label: escribe solo los números del identificador.", 422);
    }
    return $value;
}

/**
 * Lista de objetos con los textos de $rules (clave => [etiqueta, máximo]), todos obligatorios.
 */
function object_list(mixed $value, string $label, int $maxItems, array $rules): array
{
    if (!is_array($value) || !array_is_list($value) || count($value) > $maxItems) {
        fail("$label: se esperaba una lista de como máximo $maxItems elementos.", 422);
    }
    return array_map(function (mixed $item) use ($label, $rules): array {
        if (!is_array($item)) {
            fail("$label: elemento no válido.", 422);
        }
        $clean = [];
        foreach ($rules as $key => [$name, $max]) {
            $clean[$key] = text_value($item[$key] ?? '', "$label, $name", $max, true);
        }
        return $clean;
    }, $value);
}

function update_settings(): never
{
    require_admin();
    $body = body();

    // Primero se valida todo: con un solo dato inválido no se guarda nada.
    $fields = [];
    foreach (array_keys(TEXT_SETTINGS) as $name) {
        if (array_key_exists($name, $body)) {
            $fields[$name] = setting_value($name, $body[$name]);
        }
    }
    if (array_key_exists('mostrar_tarifas', $body)) {
        $fields['mostrar_tarifas'] = bool_value($body['mostrar_tarifas'], 'Mostrar tarifas');
    }
    if (array_key_exists('metricas', $body)) {
        $metrics = object_list($body['metricas'], 'Métricas', 12, ['etiqueta' => ['etiqueta', 60], 'valor' => ['valor', 20]]);
        $fields['metricas'] = json_encode($metrics, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    $faqs = array_key_exists('faqs', $body)
        ? object_list($body['faqs'], 'Preguntas frecuentes', 50, ['pregunta' => ['pregunta', 255], 'respuesta' => ['respuesta', 5000]])
        : null;

    db()->beginTransaction();
    // El logo y la foto de portada solo se suben por upload.php: aquí null los quita
    // y lo demás se ignora.
    $removed = [];
    foreach (['logo', 'hero_imagen'] as $image) {
        if (array_key_exists($image, $body) && $body[$image] === null) {
            $removed[] = db()->query("SELECT $image FROM settings WHERE id = 1 FOR UPDATE")->fetchColumn() ?: null;
            $fields[$image] = null;
        }
    }
    update_row('settings', 1, $fields);
    if ($faqs !== null) {
        run('DELETE FROM faqs');
        foreach ($faqs as $position => $faq) {
            insert_row('faqs', $faq + ['orden' => $position + 1]);
        }
    }
    db()->commit();
    array_map(delete_upload(...), $removed);
    json_out(settings_read());
}

if (query_string('action') !== '') {
    fail('Acción no encontrada.', 404);
}
require_method('GET', 'PUT') === 'GET' ? json_out(settings_read()) : update_settings();
