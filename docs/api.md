# Contrato de la API

Base: `/api/`. Tipos de respuesta: `src/lib/types.ts`. Esquema: `database/schema.sql`.

`auth.php` está implementado. `categories`, `services`, `settings` (tarea 3), `talent` (tarea 4) y `upload` (tarea 5) se implementan contra este documento.

## Reglas comunes

- Respuestas JSON (UTF-8, `Cache-Control: no-store`). Errores: `{"error": "mensaje en español"}`; nunca incluyen detalles internos.
- Cuerpos de escritura en JSON (`Content-Type: application/json`), salvo la subida (`multipart/form-data`). Los campos desconocidos se ignoran.
- Booleanos como `true`/`false` JSON (PDO devuelve 0/1: convertir). Ids y `orden` como números.
- Sesión: cookie `talento_sid` (`HttpOnly`, `SameSite=Lax`, `Secure` bajo HTTPS), mismo origen.
- CSRF: todo `POST`, `PUT` y `DELETE` envía `X-CSRF-Token` con el último `csrf` recibido de `auth.php`. El token cambia al instalar, entrar, salir y cambiar la contraseña.
- Escrituras de administración: sin sesión 401; con sesión y token ausente o inválido 403.
- Los errores de datos nunca usan 401. Un 401 significa sesión caducada, salvo en `action=login`, donde son credenciales erróneas.
- Tras un 401 de sesión caducada, el panel pide `GET auth.php` (token CSRF nuevo) antes de mostrar el acceso y enviar `action=login`.
- Sesión de administrador: máximo 8 horas desde el acceso, haya o no actividad.

| Estado | Significado |
|---|---|
| 200 / 201 | Correcto / creado |
| 400 | El cuerpo no es un objeto JSON (`[1,2]`, `5` o `"x"` también) |
| 401 | Sin sesión (o credenciales erróneas en el acceso) |
| 403 | CSRF inválido o instalación no permitida |
| 404 | Recurso o `action` inexistente; `id` ausente o no numérico |
| 405 | Método no admitido (con cabecera `Allow`) |
| 409 | Conflicto (duplicado, categoría en uso) |
| 413 / 415 | Archivo demasiado grande / tipo no admitido |
| 422 | Dato inválido |
| 429 | Demasiados intentos (`Retry-After: 900`) |
| 500 | `{"error":"Error interno del servidor."}` |

### Lecturas públicas y de administración

En `categories`, `services` y `talent`, un `GET` devuelve solo registros con `visible = true`, haya sesión o no. Con `?admin=1` devuelve todos (y `talent` añade `contacto`); `?admin=1` sin sesión responde 401.

Orden de las listas: `orden`, luego `id`. Un registro nuevo recibe `orden` = máximo + 1.

`tarifa` se omite (la clave no existe) en lecturas públicas cuando `settings.mostrar_tarifas` es `false`; con `?admin=1` siempre viene.

### Operaciones comunes (categories, services, talent)

- `PUT ?id=N` es parcial: solo cambia los campos enviados. Responde el registro completo (forma de administración).
- `DELETE ?id=N` → 200 `{"ok": true}`.
- `PUT ?action=reorder` con `{"ids": [3, 1, 2]}` → 200 `{"ok": true}`. `orden` = posición en la lista; ids inexistentes se ignoran; 422 si no es una lista de enteros positivos.
- Las escrituras devuelven la forma de administración (con `tarifa` y `contacto`).

### Slugs

Minúsculas, sin tildes ni `ñ` (`n`), separados por `-`. Repetidos: `-2`, `-3`... Se generan al crear y **no cambian** al editar (los enlaces compartidos siguen funcionando).

## auth.php

### `GET auth.php`
200 `{"authenticated": false, "needs_setup": false, "csrf": "<64 hex>"}`. Crea la sesión si no existe. `needs_setup` es `true` mientras no haya ningún administrador. Todas las respuestas correctas de `auth.php` tienen esta forma.

### Primera instalación
1. `GET auth.php`: devuelve la cookie de sesión, `csrf` y `needs_setup: true`.
2. El panel muestra la pantalla de instalación (llave, usuario, contraseña).
3. `POST auth.php?action=setup` con esa cookie y `X-CSRF-Token: <csrf>`. Sin el paso 1 responde 403.
4. 201: sesión iniciada; usar el `csrf` nuevo.

### `POST auth.php?action=setup`
Cuerpo `{"setup_key": "...", "usuario": "...", "password": "..."}`. Solo CSRF.
- 201 `{"authenticated": true, "needs_setup": false, "csrf"}` (queda con la sesión iniciada).
- 403 si ya hay un administrador, o `setup_key` es errónea, o la de `config.php` está vacía o es la del ejemplo.
- 422 `usuario` fuera de 3–60 caracteres o `password` fuera de 10–72.
- 429 tras 5 llaves erróneas.

### `POST auth.php?action=login`
Cuerpo `{"usuario": "...", "password": "..."}`. Solo CSRF.
- 200 `{"authenticated": true, "needs_setup": false, "csrf"}` con identificador de sesión nuevo.
- 401 usuario o contraseña incorrectos.
- 429 en el sexto intento fallido por IP en 15 minutos, aunque la contraseña sea correcta. Un acceso correcto reinicia la cuenta.

### `POST auth.php?action=logout`
Sin cuerpo. Sesión + CSRF. 200 `{"authenticated": false, "needs_setup": false, "csrf"}`.

### `POST auth.php?action=password`
Cuerpo `{"current": "...", "password": "..."}`. Sesión + CSRF.
- 200 `{"authenticated": true, "needs_setup": false, "csrf"}`; las demás sesiones dejan de valer.
- 422 contraseña actual errónea o nueva fuera de 10–72.
- 429 tras 5 contraseñas actuales erróneas (comparte la cuenta con el acceso).

## categories.php

| Método | Cuerpo | Respuesta |
|---|---|---|
| `GET` (`?admin=1`) | | 200 `Category[]` |
| `POST` | `{"nombre", "visible"?}` | 201 `Category` |
| `PUT ?id=` | `{"nombre"?, "visible"?}` | 200 `Category`; 404 |
| `DELETE ?id=` | | 200 `{"ok":true}`; 404; 409 si algún talento la usa |
| `PUT ?action=reorder` | `{"ids"}` | 200 `{"ok":true}` |

`nombre`: obligatorio, máx. 80, único (409 si se repite, sin distinguir mayúsculas). Ocultar una categoría la quita de los filtros; no oculta a su talento.

## services.php

| Método | Cuerpo | Respuesta |
|---|---|---|
| `GET` (`?admin=1`) | | 200 `Service[]` |
| `POST` | `{"nombre", "descripcion"?, "tarifa"?, "visible"?}` | 201 `Service` |
| `PUT ?id=` | los mismos, parciales; `"imagen": null` quita la imagen y borra el archivo | 200 `Service`; 404 |
| `DELETE ?id=` | | 200 `{"ok":true}` (borra también su imagen); 404 |
| `PUT ?action=reorder` | `{"ids"}` | 200 `{"ok":true}` |

`nombre` obligatorio, máx. 120; `descripcion` máx. 5000; `tarifa` texto libre, máx. 80. La imagen se sube por `upload.php`: un `imagen` de texto en el cuerpo (p. ej. el recibido antes) se ignora, nunca da 422; solo `null` tiene efecto.

## events.php

Galería de trabajos realizados. Mismas operaciones comunes que services (lectura, `?admin=1`, crear, editar, borrar, `action=reorder`). Forma: `{ id, nombre, imagen, visible, orden }`. `nombre` obligatorio, máx. 120. La foto se sube por `upload.php` con `target=event`. La lectura pública solo devuelve los visibles que ya tienen foto. La primera es la portada del sitio si no hay `hero_imagen`.

## settings.php

### `GET settings.php`
Público. 200 `Settings` (incluye `metricas` y `faqs` ordenadas). `mostrar_tarifas` booleano. La fila única ya existe (la crea `schema.sql`); `id` no se devuelve.

### `PUT settings.php`
Sesión + CSRF. Parcial: cualquier subconjunto de `Settings`. 200 `Settings` actualizado. 422 si algo es inválido (no se guarda nada).

| Campo | Regla |
|---|---|
| `nombre_agencia` | máx. 120 |
| `whatsapp`, `telefono` | vacío o dígitos, espacios, `+ ( ) -`; máx. 30 |
| `correo` | vacío o correo válido; máx. 190 |
| `direccion` | máx. 190 |
| `instagram`, `facebook`, `tiktok` | vacío o URL `http://` / `https://`; máx. 255 |
| `hero_titulo` | máx. 160 |
| `hero_texto`, `sobre_texto` | máx. 5000 |
| `mostrar_tarifas` | booleano |
| `metricas` | lista (máx. 12) de `{"etiqueta" (1–60), "valor" (1–20)}`; sustituye la anterior |
| `faqs` | lista (máx. 50) de `{"pregunta" (1–255), "respuesta" (1–5000)}`; sustituye todas, `orden` = posición, los `id` cambian |
| `logo` | `null` quita y borra el archivo; un texto (p. ej. el recibido antes) se ignora, nunca da 422; se sube por `upload.php` |

## talent.php

### `GET`
- `GET talent.php` → 200 `Talent[]` visibles, con `fotos` y sin `contacto`.
- `?categoria=<slug de categoría>` filtra; slug desconocido o de una categoría oculta → `[]`.
- El `categoria_id` de un talento puede apuntar a una categoría oculta, que no aparece en la lista pública de categorías: la web debe tolerarlo.
- `?slug=<slug>` → 200 `Talent` (un objeto); 404 si no existe o está oculto.
- `?admin=1` (sesión) → todos, con `contacto` (`{"telefono":"","email":""}` si no hay). Admite `categoria` y `slug`.

La respuesta pública **no contiene** las claves `contacto`, `telefono` ni `email`, aunque haya sesión.

### Escrituras (sesión + CSRF)

| Método | Cuerpo | Respuesta |
|---|---|---|
| `POST` | `TalentInput` (`codigo` y `nombre` obligatorios) | 201 `Talent` |
| `PUT ?id=` | `TalentInput` parcial | 200 `Talent`; 404 |
| `DELETE ?id=` | | 200 `{"ok":true}`; borra en disco los archivos de `photos.archivo` de ese talento y sus filas; 404 |
| `PUT ?action=reorder` | `{"ids"}` | 200 `{"ok":true}` |

```ts
TalentInput = {
  codigo: string            // ^[A-Za-z0-9_-]{1,40}$ (nombra la carpeta de fotos); 409 si se repite; inmutable
  nombre: string            // 1–120
  categoria_id?: number | null  // 422 si no existe
  ciudad?: string           // máx. 80
  estatura?: number | null  // entero en cm, 50–250
  descripcion?: string      // máx. 5000
  tarifa?: string           // máx. 80
  visible?: boolean         // por defecto true
  contacto?: { telefono?: string /* máx. 40 */, email?: string /* vacío o válido, máx. 190 */ }
}
```

`codigo` es inmutable: en `PUT` se puede omitir o repetir igual; un valor distinto responde 422.

`contacto` en `PUT` se combina con lo guardado: una clave omitida se conserva y `""` la borra (`{"contacto": {"email": ""}}` borra el correo y deja el teléfono).

Campos de perfil añadidos: `provincia` (máx. 40), `idiomas` (máx. 120, separados por comas) y `medidas` (máx. 80); texto, opcionales y públicos.

## upload.php

Todo con sesión + CSRF. Imágenes JPEG, PNG o WebP (según su contenido), máx. 8 MB, lado mayor 1600 px, con la orientación EXIF aplicada, guardadas como WebP con nombre aleatorio en `talent/<codigo>/`, `services/` o `logo/`.

### `POST upload.php` (`multipart/form-data`)
Campos: `target` = `talent` | `service` | `logo`; `id` (talento o servicio; no se usa con `logo`); `files[]` (uno o más para `talent`, exactamente uno para `service` y `logo`).

| `target` | 201 |
|---|---|
| `talent` | `Photo[]`: todas las fotos de ese talento |
| `service` | `Service` actualizado (la imagen anterior se borra) |
| `logo` | `Settings` actualizado (el logo anterior se borra) |

Errores: 404 `id` inexistente; 413 archivo de más de 8 MB, `UPLOAD_ERR_INI_SIZE`, `UPLOAD_ERR_FORM_SIZE` o cuerpo mayor que `post_max_size`; 415 no es JPEG/PNG/WebP; 422 `target` inválido o sin archivos. Si un archivo falla no se guarda ninguno.

Cuando el cuerpo supera `post_max_size`, PHP deja `$_POST` y `$_FILES` vacíos: comprobar `CONTENT_LENGTH` antes de validar campos.

PHP avisa de ese exceso antes de ejecutar el código; para que el aviso no preceda al JSON se requiere `display_startup_errors=0` (y `display_errors=0`). En el hosting lo fija `public/api/.user.ini` (CGI/LiteSpeed; con `mod_php` hay que ponerlo en `php.ini`); `npm run api` y las pruebas lo pasan con `-d`.

### Orden, principal y borrado
La primera foto de un talento queda como principal.

| Petición | Cuerpo | 200 |
|---|---|---|
| `PUT ?action=order` | `{"talent_id": 4, "ids": [9, 7, 8]}` | `Photo[]` en el nuevo orden |
| `PUT ?action=primary&id=<foto>` | | `Photo[]` del talento, una sola `principal` |
| `DELETE ?id=<foto>` | | `Photo[]` restantes; si era la principal, pasa a la primera por `orden` |

404 si la foto o el talento no existen.

## Vista previa al compartir (modelo.php)

- `GET /modelo/<slug>` → `index.html` con título, descripción y etiquetas Open Graph del perfil. Oculto o inexistente: 404 con el `index.html` sin datos (la aplicación muestra «no disponible»). Sin base de datos: 503 con el `index.html`.
- `GET /modelo/<slug>/og.jpg` → foto principal en JPEG (lado máximo 1200 px); 404 si el perfil está oculto o no tiene foto.
- Las direcciones absolutas salen de `base_url` de `config.php`; si falta, de la cabecera `Host` cuando tiene forma de dominio.

## Desarrollo y pruebas

- Local: copiar `public/api/config.example.php` a `config.php`; `npm run db`, `npm run api`, `npm run dev`.
- Si `php` no está en el PATH, definir `PHP_BIN` (lo usan `npm run api` y las pruebas).
- PHP: cada endpoint hace `require __DIR__ . '/lib/auth.php';`, que carga `db()`, `config()`, `uploads_dir()`, `json_out()`, `fail()`, `body()`, `is_admin()`, `require_admin()` (incluye CSRF) y el manejo de errores.
- Pruebas: `tests/api/setup.ts` (`startApi`, `createAdmin`, `login`) usa la base `talento_test` y carpetas temporales; el uso está en su cabecera. `uploads` temporal: `api.uploadsDir` (se comprueba en disco, no por HTTP). Para `post_max_size`: `startApi({ ini: { post_max_size: '1M' } })`.
