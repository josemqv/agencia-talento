<?php
// Copia este archivo como config.php (misma carpeta) y completa los datos.
// config.php no se sube a Git.
return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'talento',
    'db_user' => 'usuario',
    'db_pass' => '',
    // Llave para crear el primer administrador. Cámbiala por una frase larga y
    // aleatoria: con este valor de ejemplo, o vacía, la instalación se rechaza.
    'setup_key' => 'CAMBIA-ESTA-LLAVE',
    // Dirección de la web, sin barra final. Se usa en la vista previa al compartir
    // un perfil; sin ella se toma la de cada petición.
    // 'base_url' => 'https://tudominio.com',
    // Opcional: carpeta de las fotos subidas. Por defecto, uploads/ junto a api/.
    // 'uploads_dir' => __DIR__ . '/../uploads',
    // Opcional: carpeta de sesiones, fuera de la raíz web. Por defecto,
    // .talento-sessions junto a ella (si no se puede escribir, la de PHP).
    // 'session_dir' => '/home/usuario/.talento-sessions',
];
