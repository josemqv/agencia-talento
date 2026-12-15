# CLAUDE.md — catálogo de talento

Web editorial para una agencia de modelos y edecanes, con panel `/admin`, API PHP
y MySQL, desplegada en Hostinger Pro. Guías de usuario: `DEPLOY_HOSTINGER.md`
(instalación) y `MANUAL_ADMIN.md` (panel). Contrato de la API: `docs/api.md`.

## Stack

- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4 (`@tailwindcss/vite`),
  `react-router` 8, `framer-motion` (con `LazyMotion` + `m`, modo `strict`),
  `lucide-react`. Tipografías autoalojadas con `@fontsource-variable`
  (Cormorant Garamond para titulares, Plus Jakarta Sans para UI).
- **API:** PHP 8.2+ sin Composer en `public/api/`, PDO con consultas preparadas.
- **Base de datos:** MariaDB/MySQL. `database/schema.sql` es idempotente (se puede
  volver a importar para migrar sin borrar datos).
- **Pruebas:** Vitest con tres proyectos: `web` (jsdom + Testing Library),
  `api` (levanta `php -S` contra MariaDB local en 127.0.0.1:3307) y `seed`.

## Estructura

```
src/
  App.tsx              rutas públicas + /admin (carga diferida)
  components/          SiteLayout (header 72px, menú móvil, WhatsApp flotante),
                       TalentCard/TalentGrid, Casting (cajón), CastingButton,
                       CompCard (impresión), Lightbox, Panel (diálogo lateral),
                       Reveal (aparición al scroll), Secciones, ServiceIndex, Footer
  pages/               Inicio, Catalogo, Perfil, Servicios, Agencia, Legal, Postulate
  admin/               panel: TalentList, TalentForm, PhotoManager, Importer,
                       Services, Events, Categories, Settings, Password, ui.tsx
  lib/                 api.ts (fetch + CSRF), casting.ts (localStorage + ?casting=),
                       cotizacion.ts (mensaje de WhatsApp/correo), filtros.ts,
                       hoja.ts (lectura CSV/XLSX compartida con el seed),
                       seo.ts (meta + JSON-LD), analitica.ts (GA4/GTM/Pixel)
public/
  .htaccess            HTTPS, SPA, seguridad, caché, sitemap.xml/robots.txt
  api/                 auth, talent, upload, services, events, categories,
                       settings, backup (+ lib/ y config.example.php)
  modelo.php           sirve index.html con meta/OG por ruta (bots y WhatsApp)
  sitemap.php robots.php
scripts/               seed-from-assets.ts, validate-talent.ts, db.mjs, php.mjs,
                       publish-deploy.sh (rama deploy)
client-assets/ejemplo  datos demo (fotos = URLs de Unsplash)
tests/                 web/, api/, seed/
```

## Comandos

```bash
npm ci
npm run db            # MariaDB local (datos en .local/mariadb-data)
npm run api           # API en localhost:8000 (necesita public/api/config.php)
npm run dev           # Vite en localhost:5173, proxy /api y /uploads → 8000
npm test              # las tres suites
npx vitest run --project web
npm run build         # tsc --noEmit + vite build → dist/
npm run validate:talent [carpeta]
npm run seed -- client-assets/ejemplo   # genera database/seed.sql y uploads
```

`PHP_BIN` apunta a `php.exe` si no está en el PATH. En la máquina de desarrollo
actual, el Control de aplicaciones de Windows bloquea `php.exe` y el Chromium de
Playwright: las suites `api` y `seed` solo corren en CI (GitHub Actions).

## Despliegue

`push` a `main` → workflow **Publicar** (`npm test`, `npm run build`) →
`scripts/publish-deploy.sh` publica `dist/` en la rama `deploy` → webhook de
Hostinger hace `git pull` en `public_html`. `uploads/`, `public/uploads/`,
`public/api/config.php`, `database/seed.sql` y los datos reales de
`client-assets/` están en `.gitignore` y nunca viajan en el despliegue.

## Convenciones

- **Idioma:** textos de la interfaz, mensajes de error de la API, comentarios y
  commits en **español**. Mensajes de commit tipo `feat:` / `fix:` / `docs:`.
- **Lógica intacta:** el rediseño visual no cambia contratos de la API. Si un
  campo nuevo se añade, va en `schema.sql` (con `ADD COLUMN IF NOT EXISTS`),
  en la API, en `src/lib/types.ts`, en `docs/api.md`, en el formulario del panel
  y en `tests/web/fixtures.ts`.
- **Diseño editorial:** tokens en `src/index.css` (`papel` #FAF9F6, `tinta`
  #0E0E10, `oro` #B89658, `linea` #E5E2DC, `piedra`). Clases utilitarias propias:
  `titular` (serif), `rotulo` (mayúsculas 11–12px con tracking), `marco`
  (contenedor máx. 1440px), `boton` / `boton-lleno`, `enlace`, `sobre-oscuro`.
  Fotos con `object-cover object-top`, proporción `aspect-3/4`, `loading="lazy"`
  y `decoding="async"`. Cursivas estratégicas con `<em>` o `*asteriscos*` en los
  ajustes (`Enfasis`).
- **Movimiento:** curva `SUAVE` = `cubic-bezier(0.22, 1, 0.36, 1)` en
  `components/Reveal.tsx`; siempre bajo `MotionConfig reducedMotion="user"`.
- **Accesibilidad:** objetivos táctiles de 44px (`min-h-11`), `aria-label` en
  iconos, `aria-disabled` (no `disabled`) en botones ocupados para no perder el
  foco, foco al contenido al cambiar de ruta. Las pruebas buscan por rol y nombre
  accesible: si cambias un texto visible, actualiza las pruebas.
- **Privacidad:** teléfono y correo del talento viven en `talent_private` y solo
  salen con sesión de administrador; nunca se pintan en la web pública.
- **Seguridad de la API:** todas las escrituras exigen sesión + cabecera
  `X-CSRF-Token`; subida de imágenes con validación de MIME/tamaño y
  re-codificación a WebP; `backup.php` requiere sesión.
- **Verificación:** antes de dar algo por hecho, `npm run build` y
  `npx vitest run --project web`; revisar en 390px y 1440px que no haya
  desbordamiento horizontal ni texto encimado.
