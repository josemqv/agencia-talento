<?php
// Lo usa scripts/seed-from-assets.ts: convierte las fotos de la carga inicial.
// Entrada (JSON): {"uploads": ruta, "photos": [{"source", "folder", "name"}]}.

require __DIR__ . '/../public/api/lib/images.php';

$input = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
protect_uploads($input['uploads']);

foreach ($input['photos'] as $photo) {
    $folder = "{$input['uploads']}/{$photo['folder']}";
    try {
        $saved = save_image($photo['source'], $folder);
    } catch (ImageError $e) {
        fwrite(STDERR, "{$photo['source']}: {$e->getMessage()}\n");
        exit(1);
    }
    rename("$folder/$saved", "$folder/{$photo['name']}");
}
