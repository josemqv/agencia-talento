# Manual del panel de administración

Todo el contenido de la web se cambia desde **`https://tudominio.com/admin`**, sin
tocar código. Esta guía explica cada sección. (Para instalar la web, consulta
[DEPLOY_HOSTINGER.md](DEPLOY_HOSTINGER.md).)

## Entrar

1. Abre `https://tudominio.com/admin`.
2. Escribe tu **usuario** y **contraseña** y pulsa **Entrar**.

Tras varios intentos fallidos el acceso se bloquea unos minutos: es una
protección contra quien intente adivinar la contraseña. Si la sesión caduca
mientras trabajas, el panel te pide entrar otra vez sin perder lo escrito.

Para cambiar la contraseña: menú **Contraseña**. No hay opción de «olvidé mi
contraseña»; guárdala en un lugar seguro.

## Perfiles (modelos y edecanes)

Es la pantalla de inicio del panel.

- **Buscar** por nombre, código o ciudad, y **filtrar por categoría**.
- Interruptor **Visible**: muestra u oculta el perfil en la web sin borrarlo.
- Interruptor **Destacado**: el perfil aparece en la portada (★).
- Flechas **Subir / Bajar**: el orden del catálogo. Se desactivan mientras
  buscas o filtras; quita la búsqueda para ordenar.
- **Editar** y **Eliminar** (eliminar borra también todas sus fotos y no se
  puede deshacer; si solo quieres retirarlo, apaga «Visible»).

### Crear o editar un perfil

Pulsa **Nuevo perfil** o **Editar**. Datos:

| Campo | Notas |
|---|---|
| Código | Único (por ejemplo `MOD-01`). Aparece en la web y en el casting. No se puede cambiar después. |
| Nombre, categoría, género | El nombre artístico es el que se ve en la web. |
| Ciudad, provincia | Ciudad visible en la tarjeta; la provincia sirve para el filtro. |
| Estatura (cm), medidas, talla, calzado, ojos, cabello | Forman la ficha técnica y la comp card. Los vacíos no se muestran. |
| Idiomas, especialidades | Separados por comas. Sirven para los filtros del catálogo. |
| Experiencia, descripción | Texto libre del perfil. |
| Tarifa | Solo se ve si activas las tarifas en **Ajustes**. |
| Visible, Destacado, Disponible para viajar | Casillas sí/no. |
| Teléfono y correo privados | **Nunca** se muestran en la web. Solo los ves tú. |

Pulsa **Guardar cambios**. Si sales con cambios sin guardar, el panel te avisa.

### Fotos del perfil

Después de crear el perfil aparece la sección de fotos:

- **Añadir fotos**: puedes elegir varias a la vez (JPG, PNG o WebP, máximo
  8 MB cada una). Se comprimen y redimensionan solas. En computadora también
  puedes **arrastrarlas** desde una carpeta y soltarlas sobre la sección Fotos.
- **Hacer principal**: la foto de portada del perfil (la de la tarjeta del
  catálogo y la de la vista previa al compartir por WhatsApp).
- **Mover antes / después**, o arrastrar una miniatura y soltarla sobre otra:
  el orden del book. La segunda foto es la que se ve al pasar el cursor sobre
  la tarjeta.
- **Eliminar** una foto la borra del sitio.

Consejo: usa fotos verticales (3:4), de al menos 1200 px de alto y con la cara en
la parte de arriba: la web recorta desde arriba.

### Importar muchos perfiles a la vez (Excel o CSV)

En **Perfiles**, pulsa **Importar Excel o CSV**:

1. Prepara una hoja con una fila por persona y estas columnas (la primera fila
   son los títulos): `codigo` y `nombre` (obligatorias), `categoria`, `genero`,
   `ciudad`, `provincia`, `estatura` (en cm), `talla`, `medidas`, `calzado`,
   `ojos`, `cabello`, `idiomas`, `especialidades`, `experiencia`,
   `descripcion`, `tarifa`, `viaja`, `destacado`, `visible` (escribe *sí* o *no*),
   `telefono`, `email` y `fotos_url` (direcciones `https://` separadas por
   espacios). Hay un ejemplo en `client-assets/ejemplo/talento.csv`.
2. Elige el archivo (`.xlsx`, `.csv` o `.json`). El panel revisa la hoja y te
   dice qué fila tiene errores, o cuántos perfiles se crearán y cuántos se
   actualizarán.
3. Pulsa **Importar**. No cierres la página hasta que termine.

- Si el **código** ya existe, el perfil se **actualiza**; las celdas vacías no
  borran lo que ya había.
- Las **categorías** que no existan se crean solas.
- Las fotos de `fotos_url` solo se añaden a perfiles sin fotos. Si alguna no se
  puede descargar, el panel te lo dice y puedes subirla a mano.

## Servicios

Menú **Servicios**: los servicios para eventos (por ejemplo «Edecanes AAA» o
«Protocolo bilingüe»).

- **Nuevo servicio**: nombre, descripción, **qué incluye** (una línea por cada
  inclusión, hasta 12), tarifa opcional e imagen.
- Interruptor **Visible**, flechas para ordenar, **Editar** y **Eliminar**.

## Eventos

Menú **Eventos**: la galería de trabajos realizados que se ve en la página Agencia (y la primera foto sirve de portada si no eliges otra en Ajustes). Cada
evento lleva un nombre y una foto. Se ordenan, ocultan y eliminan igual que los
servicios.

## Categorías

Menú **Categorías**: los grupos del catálogo (Edecanes AAA, Modelos comerciales…).
Puedes crearlas, renombrarlas, ordenarlas y ocultarlas. Las cuatro primeras
categorías visibles aparecen en la barra inferior de la portada.

## Ajustes

Menú **Ajustes** (dirección `/admin/configuracion`). Está dividido en cuatro
pestañas: **Identidad y contacto**, **Portada y cifras**, **Preguntas y legales** y
**SEO, analítica y respaldo**. El logo y la foto de portada se guardan al elegirlos;
el resto se guarda con **Guardar cambios**, que guarda las cuatro pestañas a la vez.
Si falta un dato obligatorio en otra pestaña, el panel la abre y lo señala.

| Pestaña y sección | Qué cambia |
|---|---|
| Identidad · Logo | Sin logo se muestra el nombre de la agencia en letra elegante. |
| Portada · Foto de portada | Foto vertical a pantalla completa en la portada. Sin ella se usa la primera foto de Eventos. |
| Identidad · Agencia y contacto | Nombre, **WhatsApp de cotizaciones** (con código de país, por ejemplo `+52 55 1234 5678`), correo, teléfono y dirección. Sin WhatsApp no aparece el botón flotante ni el envío por WhatsApp; sin correo, el envío por correo. |
| Identidad · Redes sociales | Instagram, Facebook, TikTok (dirección completa con `https://`). Las vacías no se muestran. |
| Portada · Textos de la web | Título y texto de portada (las palabras entre `*asteriscos*` salen en cursiva), «Sobre nosotros» y sectores atendidos (separados por comas, salen en la cinta de la portada). |
| Portada · Cifras destacadas | Por ejemplo «300» y «Eventos atendidos». |
| Preguntas y legales · Preguntas frecuentes | Se muestran en la portada y Google las lee como FAQ. |
| Preguntas y legales · Textos legales | Aviso de privacidad y términos (páginas enlazadas en el pie). |
| SEO · Buscadores y analítica | Título y descripción para Google; identificador de **Google Analytics 4** (`G-...`) o **Tag Manager** (`GTM-...`) y de **Meta Pixel** (solo números). Con estos datos, el código se instala solo en la web. |
| Identidad · Tarifas | Si se muestran o no las tarifas en la web (por defecto no). |
| SEO · Respaldo | Botón **Descargar respaldo completo**: ver abajo. |

## Cómo llegan las cotizaciones

Los visitantes eligen perfiles con **+ Añadir al casting**, abren **Casting (n)**,
completan tipo de evento, fechas, ciudad, jornada y extras, y pulsan **Enviar por
WhatsApp** o **por correo**. Te llega un mensaje con la lista de perfiles (nombre y
código) y un enlace que abre exactamente esa selección en la web.

## Copias de seguridad

En **Ajustes** → pestaña **SEO, analítica y respaldo** → **Respaldo**:

- **Descargar respaldo completo (SQL)**: todos los datos del panel, listo para
  importar en phpMyAdmin si algún día hace falta restaurar.
- **Descargar en JSON**: los mismos datos en un formato legible.

El respaldo **no** incluye las fotos: descárgalas de vez en cuando desde el
Administrador de archivos de Hostinger (carpeta `public_html/uploads`). Guarda los
respaldos en un lugar seguro: contienen teléfonos y correos.

## Preguntas habituales

**Cambié una foto o un nombre y WhatsApp sigue mostrando la vista previa antigua.**
WhatsApp y las redes guardan la vista previa un tiempo; se actualiza sola.

**Oculté un perfil, ¿se pueden seguir viendo sus fotos?** Quien ya tenga la
dirección directa de una foto podría verla. Para retirarla del todo, elimina la foto.

**Los perfiles de ejemplo.** Si la web se instaló con datos de ejemplo, cambia el
WhatsApp y el correo en **Ajustes** y elimina esos perfiles antes de anunciar la web.
