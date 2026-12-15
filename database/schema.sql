-- Esquema del catálogo (MariaDB 10.2+). Importar en phpMyAdmin sobre una base vacía.
-- Volver a importarlo no borra ni modifica datos existentes.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS admins (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_admins_usuario (usuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Intentos de acceso recientes, para limitar la fuerza bruta por IP.
CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(45) NOT NULL,
  attempted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_login_attempts_ip (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  orden INT NOT NULL DEFAULT 0,
  visible TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_categories_nombre (nombre),
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Solo datos publicables. El contacto de cada persona va en talent_private.
CREATE TABLE IF NOT EXISTS talent (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  categoria_id INT UNSIGNED NULL,
  ciudad VARCHAR(80) NOT NULL DEFAULT '',
  estatura SMALLINT UNSIGNED NULL COMMENT 'centímetros',
  provincia VARCHAR(40) NOT NULL DEFAULT '',
  idiomas VARCHAR(120) NOT NULL DEFAULT '' COMMENT 'separados por comas',
  medidas VARCHAR(80) NOT NULL DEFAULT '',
  genero VARCHAR(20) NOT NULL DEFAULT '',
  talla VARCHAR(20) NOT NULL DEFAULT '',
  calzado VARCHAR(20) NOT NULL DEFAULT '',
  ojos VARCHAR(40) NOT NULL DEFAULT '',
  cabello VARCHAR(40) NOT NULL DEFAULT '',
  especialidades VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'separadas por comas',
  experiencia TEXT NOT NULL DEFAULT (''),
  viaja TINYINT(1) NOT NULL DEFAULT 0,
  destacado TINYINT(1) NOT NULL DEFAULT 0,
  descripcion TEXT NOT NULL DEFAULT (''),
  tarifa VARCHAR(80) NOT NULL DEFAULT '',
  visible TINYINT(1) NOT NULL DEFAULT 1,
  orden INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_talent_codigo (codigo),
  UNIQUE KEY uq_talent_slug (slug),
  KEY ix_talent_visible (visible, orden),
  CONSTRAINT fk_talent_categoria FOREIGN KEY (categoria_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Instalaciones anteriores a estos campos.
ALTER TABLE talent ADD COLUMN IF NOT EXISTS provincia VARCHAR(40) NOT NULL DEFAULT '' AFTER estatura;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS idiomas VARCHAR(120) NOT NULL DEFAULT '' COMMENT 'separados por comas' AFTER provincia;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS medidas VARCHAR(80) NOT NULL DEFAULT '' AFTER idiomas;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS genero VARCHAR(20) NOT NULL DEFAULT '' AFTER medidas;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS talla VARCHAR(20) NOT NULL DEFAULT '' AFTER genero;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS calzado VARCHAR(20) NOT NULL DEFAULT '' AFTER talla;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS ojos VARCHAR(40) NOT NULL DEFAULT '' AFTER calzado;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS cabello VARCHAR(40) NOT NULL DEFAULT '' AFTER ojos;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS especialidades VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'separadas por comas' AFTER cabello;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS experiencia TEXT NOT NULL DEFAULT ('') AFTER especialidades;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS viaja TINYINT(1) NOT NULL DEFAULT 0 AFTER experiencia;
ALTER TABLE talent ADD COLUMN IF NOT EXISTS destacado TINYINT(1) NOT NULL DEFAULT 0 AFTER viaja;

-- Nunca se consulta en respuestas públicas.
CREATE TABLE IF NOT EXISTS talent_private (
  talent_id INT UNSIGNED NOT NULL PRIMARY KEY,
  telefono VARCHAR(40) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  CONSTRAINT fk_talent_private FOREIGN KEY (talent_id) REFERENCES talent (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  talent_id INT UNSIGNED NOT NULL,
  archivo VARCHAR(255) NOT NULL COMMENT 'ruta relativa a uploads/ o dirección https:// (datos de ejemplo)',
  principal TINYINT(1) NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_photos_talent (talent_id, orden),
  CONSTRAINT fk_photos_talent FOREIGN KEY (talent_id) REFERENCES talent (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  descripcion TEXT NOT NULL DEFAULT (''),
  inclusiones TEXT NOT NULL DEFAULT ('[]') COMMENT 'JSON [texto]',
  tarifa VARCHAR(80) NOT NULL DEFAULT '',
  imagen VARCHAR(255) NULL COMMENT 'ruta relativa a uploads/ o dirección https://',
  visible TINYINT(1) NOT NULL DEFAULT 1,
  orden INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE services ADD COLUMN IF NOT EXISTS inclusiones TEXT NOT NULL DEFAULT ('[]') COMMENT 'JSON [texto]' AFTER descripcion;

-- Galería de trabajos realizados.
CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  imagen VARCHAR(255) NULL COMMENT 'ruta relativa a uploads/',
  visible TINYINT(1) NOT NULL DEFAULT 1,
  orden INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Una sola fila (id = 1).
CREATE TABLE IF NOT EXISTS settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY CHECK (id = 1),
  nombre_agencia VARCHAR(120) NOT NULL DEFAULT '',
  logo VARCHAR(255) NULL COMMENT 'ruta relativa a uploads/',
  whatsapp VARCHAR(30) NOT NULL DEFAULT '',
  correo VARCHAR(190) NOT NULL DEFAULT '',
  telefono VARCHAR(30) NOT NULL DEFAULT '',
  direccion VARCHAR(190) NOT NULL DEFAULT '',
  instagram VARCHAR(255) NOT NULL DEFAULT '',
  facebook VARCHAR(255) NOT NULL DEFAULT '',
  tiktok VARCHAR(255) NOT NULL DEFAULT '',
  hero_titulo VARCHAR(160) NOT NULL DEFAULT '',
  hero_texto TEXT NOT NULL DEFAULT (''),
  hero_imagen VARCHAR(255) NULL COMMENT 'ruta relativa a uploads/ o dirección https://',
  sobre_texto TEXT NOT NULL DEFAULT (''),
  metricas TEXT NOT NULL DEFAULT ('[]') COMMENT 'JSON [{etiqueta, valor}]',
  mostrar_tarifas TINYINT(1) NOT NULL DEFAULT 0,
  sectores VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'separados por comas',
  privacidad MEDIUMTEXT NOT NULL DEFAULT (''),
  terminos MEDIUMTEXT NOT NULL DEFAULT (''),
  seo_titulo VARCHAR(70) NOT NULL DEFAULT '',
  seo_descripcion VARCHAR(200) NOT NULL DEFAULT '',
  ga4_id VARCHAR(20) NOT NULL DEFAULT '',
  pixel_id VARCHAR(20) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE settings ADD COLUMN IF NOT EXISTS hero_imagen VARCHAR(255) NULL COMMENT 'ruta relativa a uploads/ o dirección https://' AFTER hero_texto;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS sectores VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'separados por comas';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS privacidad MEDIUMTEXT NOT NULL DEFAULT ('');
ALTER TABLE settings ADD COLUMN IF NOT EXISTS terminos MEDIUMTEXT NOT NULL DEFAULT ('');
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seo_titulo VARCHAR(70) NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seo_descripcion VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS ga4_id VARCHAR(20) NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS pixel_id VARCHAR(20) NOT NULL DEFAULT '';

INSERT IGNORE INTO settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS faqs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pregunta VARCHAR(255) NOT NULL,
  respuesta TEXT NOT NULL,
  orden INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
