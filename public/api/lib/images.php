<?php
// Imágenes subidas: se validan por su contenido y se vuelven a generar como WebP.
// No depende de config.php: también lo usa la carga inicial (scripts/seed-images.php).

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_SIDE = 1600;
// Tope para no agotar la memoria al decodificar (una foto de móvil ronda 12-50 MP).
const MAX_IMAGE_PIXELS = 50_000_000;

// Solo se sirven los WebP generados aquí; nada de la carpeta se ejecuta.
const UPLOADS_HTACCESS = <<<'HTACCESS'
# Creado por la API.
Options -Indexes
<FilesMatch "^(?!.*\.webp$)">
    Require all denied
</FilesMatch>
<IfModule mod_php.c>
    php_flag engine off
</IfModule>

HTACCESS;

/** Archivo que no se puede guardar; el código es el estado HTTP que le corresponde. */
class ImageError extends RuntimeException
{
}

/** Bytes de un valor de php.ini como "40M" (ini_parse_quantity es de PHP 8.2). */
function ini_bytes(string $value): int
{
    return (int) $value * (1024 ** (int) strpos(' KMG', strtoupper(substr(trim($value), -1))));
}

function make_dir(string $dir): void
{
    // El segundo is_dir cubre a otra petición que la haya creado entre medias.
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException("No se pudo crear la carpeta $dir");
    }
}

/** Crea uploads/.htaccess si falta. */
function protect_uploads(string $root): void
{
    make_dir($root);
    $file = "$root/.htaccess";
    if (!is_file($file) && file_put_contents($file, UPLOADS_HTACCESS) === false) {
        throw new RuntimeException("No se pudo crear $file");
    }
}

/**
 * Guarda la imagen en $destDir como WebP, derecha según su EXIF y con el lado
 * mayor de 1600 px como máximo. Devuelve el nombre del archivo (aleatorio).
 * $beforeWrite lo recibe antes de crearlo: un error fatal justo al escribir no
 * llega a devolverlo.
 */
function save_image(string $tmpPath, string $destDir, ?callable $beforeWrite = null): string
{
    if (filesize($tmpPath) > MAX_IMAGE_BYTES) {
        throw new ImageError('La imagen supera los 8 MB.', 413);
    }
    [$width, $height, $type] = @getimagesize($tmpPath) ?: [0, 0, 0];
    $load = match ($type) {
        IMAGETYPE_JPEG => imagecreatefromjpeg(...),
        IMAGETYPE_PNG => imagecreatefrompng(...),
        IMAGETYPE_WEBP => imagecreatefromwebp(...),
        default => null,
    };
    $invalid = new ImageError('No es una imagen JPEG, PNG o WebP válida.', 415);
    if (!$load || $width < 1 || $height < 1) {
        throw $invalid;
    }
    if ($width * $height > MAX_IMAGE_PIXELS) {
        throw new ImageError('La imagen tiene demasiados píxeles. Redúcela antes de subirla.', 413);
    }

    $limit = ini_get('memory_limit');
    if ($limit !== '-1' && ini_bytes($limit) < 512 * 1024 * 1024) {
        @ini_set('memory_limit', '512M');
    }
    $source = @$load($tmpPath);
    if (!$source) {
        throw $invalid;
    }

    // Copia reducida en color real (los PNG de paleta no se pueden guardar en WebP).
    $scale = min(1, MAX_IMAGE_SIDE / max($width, $height));
    $newWidth = max(1, (int) round($width * $scale));
    $newHeight = max(1, (int) round($height * $scale));
    $image = imagecreatetruecolor($newWidth, $newHeight);
    imagealphablending($image, false);
    imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
    imagecopyresampled($image, $source, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
    unset($source);

    if ($type === IMAGETYPE_JPEG) {
        // Después de reducir: girar el original gastaría el doble de memoria.
        $image = orient($image, (int) ((@exif_read_data($tmpPath) ?: [])['Orientation'] ?? 1));
    }
    imagesavealpha($image, true);

    make_dir($destDir);
    $name = bin2hex(random_bytes(16)) . '.webp';
    if ($beforeWrite) {
        $beforeWrite($name);
    }
    if (!imagewebp($image, "$destDir/$name", 82)) {
        throw new RuntimeException("No se pudo guardar la imagen en $destDir");
    }
    return $name;
}

/** Aplica la orientación EXIF (2-8). imagerotate gira en sentido antihorario. */
function orient(GdImage $image, int $orientation): GdImage
{
    $angle = [3 => 180, 5 => 270, 6 => 270, 7 => 90, 8 => 90][$orientation] ?? 0;
    if ($angle) {
        $image = imagerotate($image, $angle, 0);
    }
    if (in_array($orientation, [2, 5, 7], true)) {
        imageflip($image, IMG_FLIP_HORIZONTAL);
    } elseif ($orientation === 4) {
        imageflip($image, IMG_FLIP_VERTICAL);
    }
    return $image;
}
