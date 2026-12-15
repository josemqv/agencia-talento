# Despliegue en Hostinger Pro

Guía para publicar la web en **Hostinger** (plan Pro) con despliegue automático
desde GitHub. Los nombres de los menús de Hostinger y GitHub pueden cambiar un
poco con el tiempo. Sustituye `tudominio.com` por tu dominio.

## Qué necesitas

- Un plan de Hostinger con PHP 8.2 o superior, bases de datos MySQL y la función GIT.
- Un dominio. La web debe ir en la raíz del dominio o subdominio
  (`tudominio.com`), **no** en una carpeta (`tudominio.com/web`).
- Una cuenta de GitHub con este proyecto (puede ser un repositorio privado).

## Cómo se publica (resumen)

1. Los cambios del código se guardan en GitHub, en la rama `main`.
2. GitHub prueba y prepara la web automáticamente y la deja en la rama `deploy`.
3. Hostinger descarga la rama `deploy`.

Las **fotos** (carpeta `uploads/`) y la **configuración** (`api/config.php`) solo
existen en el hosting. Los despliegues no las tocan.

> **Atención:** no borres ni vuelvas a crear el repositorio en la pantalla **GIT**
> de hPanel sin haber descargado antes `public_html/uploads` y
> `public_html/api/config.php`. Para volver a crearlo hay que vaciar
> `public_html`, y esos dos no se pueden recuperar desde GitHub.

## Instalación, paso a paso

### 1. Preparar el hosting

En el panel de Hostinger (hPanel), entra en tu sitio web:

1. **SSL**: comprueba que el certificado esté activo. La web obliga a usar
   `https://`, así que sin certificado el navegador mostrará un aviso.
2. **Configuración PHP**: elige PHP 8.2 o superior. Deben estar activas las
   extensiones `gd`, `pdo_mysql`, `mbstring`, `fileinfo` y `exif`.

### 2. Crear la base de datos

1. En hPanel, abre **Bases de datos** → **Bases de datos MySQL**.
2. Crea una base de datos y un usuario con contraseña.
3. Apunta tres datos: nombre de la base, usuario y contraseña. Hostinger les
   pone delante algo como `u123456789_`; cópialos completos.

### 3. Crear las tablas en phpMyAdmin

1. En GitHub, abre el archivo `database/schema.sql` (rama `main`) y descárgalo
   con el botón **Download raw file**.
2. En hPanel, junto a tu base de datos, pulsa **Entrar en phpMyAdmin**.
3. Elige tu base de datos en la columna izquierda.
4. Abre la pestaña **Importar**, selecciona `schema.sql` y pulsa **Importar**
   (o **Continuar**).

Deben aparecer 10 tablas. Si actualizas un sitio ya instalado, vuelve a importar
`schema.sql`: añade las tablas y columnas nuevas sin borrar datos.

### 4. Publicar por primera vez en GitHub

1. Sube el proyecto a la rama `main` de tu repositorio (si esto lo hace quien te
   entrega el proyecto, salta al paso siguiente).
2. En GitHub, abre la pestaña **Actions** y espera a que **Publicar** termine con
   una marca verde. Suele tardar unos minutos.
3. Comprueba que existe la rama `deploy`.

Si falla con un error de permisos al publicar, ve a **Settings** → **Actions** →
**General** → **Workflow permissions** y elige **Read and write permissions**.
Después, en **Actions**, pulsa **Re-run all jobs**.

### 5. Conectar Hostinger con GitHub

1. La carpeta `public_html` debe estar vacía antes de la primera descarga. En el
   **Administrador de archivos**, activa primero **mostrar archivos ocultos** y
   borra todo lo que haya, incluidos el `.htaccess` y el `default.php` que trae
   Hostinger.
2. En hPanel, abre **Avanzado** → **GIT**.
3. Si tu repositorio es privado: copia la **clave SSH** que muestra esa pantalla
   y pégala en GitHub, en **Settings** → **Deploy keys** → **Add deploy key** (sin
   marcar permiso de escritura).
4. En **Crear un repositorio nuevo**, escribe:
   - Repositorio: `git@github.com:USUARIO/REPOSITORIO.git`
   - Rama: `deploy` (no `main`)
   - Directorio: déjalo vacío (significa `public_html`)
5. Pulsa **Crear** y después **Deploy**.

### 6. Actualizaciones automáticas (webhook)

1. En la misma pantalla de GIT, pulsa **Auto Deployment** y copia la dirección
   que aparece.
2. En GitHub: **Settings** → **Webhooks** → **Add webhook**.
3. Pega la dirección en **Payload URL**, deja el evento **Just the push event** y
   guarda.

Desde ahora, cada cambio en `main` llega solo a la web. Si alguna vez no llega,
pulsa **Deploy** en hPanel.

### 7. Crear `config.php`

Este archivo une la web con la base de datos. Lleva contraseñas: **nunca** lo
subas a GitHub ni lo compartas.

1. En el **Administrador de archivos**, entra en `public_html/api`.
2. Copia `config.example.php` y llama a la copia `config.php`.
3. Edita `config.php`:

```php
<?php
return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'u123456789_talento',   // el nombre de tu base
    'db_user' => 'u123456789_usuario',   // el usuario
    'db_pass' => 'la contraseña de la base',
    'setup_key' => 'una frase larga, inventada por ti, que nadie adivine',
    'base_url' => 'https://tudominio.com', // sin barra al final
];
```

Cuidado con las comillas: cada valor va entre comillas simples y cada línea
termina en coma. Si tu contraseña tiene una comilla simple (`'`), escribe `\'`.

`base_url` se usa al compartir un perfil por WhatsApp o redes. Si tu dominio
tiene tildes o `ñ`, escribe su forma `xn--...`.

### 8. Crear el primer administrador

1. Abre `https://tudominio.com/admin`.
2. Verás **Primera configuración**. Escribe:
   - **Llave de instalación**: el `setup_key` que pusiste en `config.php`.
   - **Usuario** y **Contraseña** (entre 10 y 72 caracteres).
3. Pulsa **Crear administrador**.

Esta pantalla solo aparece mientras no hay ningún administrador. Guarda la
contraseña en un lugar seguro: no hay opción de «olvidé mi contraseña».

### 9. Completar los datos de la agencia

En el panel, abre **Ajustes** y escribe el nombre, el WhatsApp (con el código de
país), el correo, las redes, los textos, la foto de portada, los textos legales
y, si los tienes, los identificadores de Google Analytics 4 / Tag Manager y Meta
Pixel. Los botones de cotización solo aparecen si hay WhatsApp o correo. Luego
crea categorías, perfiles (uno a uno o con **Importar Excel o CSV**) y servicios.
Cómo usar el panel: [MANUAL_ADMIN.md](MANUAL_ADMIN.md).

### 10. Comprobar buscadores y SEO

1. Abre `https://tudominio.com/sitemap.xml`: debe listar la portada, las páginas
   públicas y un `/modelo/...` por cada perfil visible, con su fecha de cambio.
2. Abre `https://tudominio.com/robots.txt`: debe bloquear `/admin` y `/api/` y
   apuntar al sitemap.
3. En [Google Search Console](https://search.google.com/search-console), añade el
   dominio y envía `https://tudominio.com/sitemap.xml`.
4. Pega la dirección de un perfil en WhatsApp: debe salir la vista previa con su
   foto y nombre. Si no, revisa `base_url` en `config.php`.

## Datos de ejemplo (opcional)

El proyecto trae 6 perfiles ficticios con fotografía editorial de Unsplash, 4
servicios, 3 eventos y preguntas frecuentes, para ver la web llena. Sirven solo en una instalación **vacía** (sin
ningún perfil). Para prepararlos hace falta un ordenador con
[Node.js 24](https://nodejs.org) y [PHP](https://www.php.net/downloads) con las
extensiones `gd` y `exif`; si no sabes instalarlos, pide ayuda o sáltate esta
parte.

1. Descarga el proyecto y, en una terminal dentro de su carpeta, ejecuta:

   ```bash
   npm ci
   npm run seed -- client-assets/ejemplo
   ```

   Se crean `database/seed.sql` y la carpeta `public/uploads`.
2. En phpMyAdmin, importa `database/seed.sql` (igual que en el paso 3, después de
   `schema.sql`).
3. Si se creó contenido en `public/uploads`, súbelo en el Administrador de archivos
   a `public_html/uploads`, incluido el archivo oculto `.htaccess`. Puedes subirlo
   comprimido en `.zip` y extraerlo allí. (Las fotos de ejemplo son direcciones de
   Unsplash y no ocupan espacio en el hosting.)

Los ejemplos traen un WhatsApp y un correo falsos: cámbialos en **Ajustes** y
elimina los perfiles de ejemplo antes de anunciar la web.

Antes de comprobar, puedes ejecutar `npm run validate:talent -- client-assets/ejemplo`
para revisar la hoja. El mismo comando de carga sirve para **tus datos reales** desde una hoja de cálculo
(`talento.csv`, `.xlsx` o `.json`) y fotos en `fotos/<codigo>/`; el formato está
explicado al principio de `scripts/seed-from-assets.ts`. Esos archivos tienen
teléfonos y correos: **no los subas a GitHub**.

## Cómo funciona el despliegue

```
GitHub (rama main) ──push──▶ GitHub Actions «Publicar»
                               npm ci · npm test · npm run build
                               └─▶ rama deploy (contenido de dist/)
Hostinger GIT ◀──webhook── GitHub    →  public_html/
```

- `dist/` incluye la web compilada, `.htaccess`, `api/` (PHP), `sitemap.php`,
  `robots.php` y `modelo.php` (vistas previas para redes).
- `uploads/` y `api/config.php` **no** están en Git (`.gitignore`) y la rama
  `deploy` nunca los trae: un `git pull` del hosting no los sobrescribe.
- `database/schema.sql` se importa a mano en phpMyAdmin (paso 3); `database/seed.sql`
  solo se genera en tu ordenador y tampoco se sube a Git.

## Copias de seguridad

GitHub **no** guarda tus datos. Hazlas de vez en cuando:

1. En el panel, **Ajustes** → **Respaldo** → **Descargar respaldo completo (SQL)**
   (o phpMyAdmin → tu base → **Exportar**).
2. Administrador de archivos → descarga `public_html/uploads` y
   `public_html/api/config.php`.

Para restaurar: importa el `.sql` en phpMyAdmin (después de `schema.sql`) y vuelve a
subir `uploads/` y `config.php`.

## Si algo falla

| Lo que ves | Qué revisar |
|---|---|
| «Error interno del servidor» | Que exista `api/config.php` y sus datos sean correctos; que hayas importado `schema.sql`; la versión y extensiones de PHP. |
| La web carga pero sin contenido | Lo mismo que arriba. |
| Error 404 al abrir `/admin` o un perfil | Que exista el archivo oculto `public_html/.htaccess` (activa «mostrar archivos ocultos»). |
| Aviso de certificado | Activa el SSL (paso 1). |
| «Demasiadas redirecciones» | En GitHub, edita `public/.htaccess`: pon `#` al principio de la línea `RewriteRule ^ https://...` y de las cuatro `RewriteCond` que la preceden. Se publicará solo. |
| No puedes crear el administrador | `setup_key` no puede estar vacía ni ser la del ejemplo. |
| Los cambios del código no llegan | GitHub **Actions** en verde; después, **Deploy** en hPanel. |

No edites a mano en el hosting los archivos que vienen de GitHub (ni `.htaccess`):
el siguiente despliegue puede fallar o deshacer el cambio. Tampoco actives en
hPanel opciones que modifiquen `.htaccess`, como «forzar HTTPS»: la web ya lo hace.

No cambies el nombre de la rama `deploy` ni la borres.

