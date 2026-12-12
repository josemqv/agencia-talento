# Opción 1: catálogo con cotización

## Para qué

La agencia no tiene web. Necesita mostrar sus modelos, edecanes y servicios, recibir solicitudes de cotización por WhatsApp o correo, y administrar todo sin programar.

## Objetivos

- Web pública: inicio, `/catalogo` con filtros por categoría, `/modelo/slug`, servicios, preguntas frecuentes y contacto.
- En cada perfil y servicio, el visitante elige cotizar por WhatsApp (`wa.me` con mensaje prellenado) o por correo (`mailto:`).
- Panel `/admin` con contraseña: crear, editar, ordenar, ocultar y eliminar modelos, fotos, servicios, categorías y tarifas; editar logo, contactos, redes, textos, métricas y FAQ; cambiar contraseña.
- Publicable en Hostinger Pro.

## Fuera de alcance

- Reservas y pagos en línea (opción 2).
- Cuentas para modelos o clientes, roles y varios idiomas.
- Formulario que envíe correo desde el servidor.

## Lo que sería un fracaso

- Que un teléfono o correo privado de una modelo salga por la API pública.
- Que un despliegue borre las fotos o la configuración.
- Que el cliente necesite a un programador para actualizar el catálogo.

## Enfoques considerados

| Enfoque | Ventaja | Costo |
|---|---|---|
| A: SPA estática y API PHP | El más simple | Los enlaces de perfil se comparten sin foto |
| **B: A más un PHP para vistas previas** | Cada perfil se comparte con foto y nombre | Un archivo y una regla en `.htaccess` |
| C: framework (Laravel o Slim) | Más estructura | Composer y más mantenimiento |

Elegido: **B**, porque la cotización circula por WhatsApp. C queda para la opción 2.

## Partes

**Frontend** (React, TypeScript, Vite, Tailwind; versiones estables actuales). Diseño editorial donde las fotos son protagonistas, pensado primero para móvil, con accesibilidad WCAG 2.2 AA.

**API** (`public/api/`, PHP 8, PDO con consultas preparadas): `auth.php`, `talent.php`, `upload.php`, `services.php`, `categories.php`, `settings.php`.

**Vista previa** (`public/modelo.php`): toma el `index.html` compilado e inserta título, descripción y foto del perfil. Un perfil oculto no expone datos.

**Base de datos** (`database/schema.sql`): administradores, talento, datos privados de contacto (tabla aparte), fotos, categorías, servicios, ajustes y FAQ.

**Seguridad:** `password_hash`, sesión en cookie `HttpOnly` con protección CSRF, límite de intentos de acceso, y lectura pública solo de registros visibles. Las subidas validan tipo MIME y tamaño, se redimensionan con GD, reciben nombres generados y se guardan donde no se puede ejecutar PHP.

**Carga inicial** (`scripts/seed-from-assets.ts`): lee CSV, XLSX o JSON de `client-assets/` y genera `database/seed.sql` y `uploads/`.

**Despliegue:** GitHub Actions compila y publica la rama `deploy`; el webhook de Hostinger la descarga. `uploads/` y `api/config.php` quedan fuera de Git; se versiona `config.example.php`.

## Datos de ejemplo

Ocho perfiles ficticios con siluetas generadas, sin fotos de personas reales, y varios servicios de muestra. Todo marcado como ejemplo y reemplazable desde `/admin` o con el script de carga.

## Decisiones propuestas por mí

- Las tarifas se guardan por perfil y servicio, **ocultas al público** por defecto, con un interruptor para mostrarlas.
- Contacto con la agencia solamente: la web nunca muestra el contacto directo de una modelo.

## Pruebas

Pruebas de la API contra MariaDB local y recorrido en navegador (catálogo, perfil, acceso, edición, subida de fotos). Requiere instalar PHP y MariaDB.

## Queda a criterio de quien construya

Paleta y tipografía, estructura interna de componentes y nombres de columnas.

## Pendiente

Tu pedido original llegó cortado en "y el script de". Si falta algo, se incorpora aquí.
