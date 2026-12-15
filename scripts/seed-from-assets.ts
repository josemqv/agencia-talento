/**
 * Carga inicial: npm run seed -- <carpeta> [--out database/seed.sql] [--uploads public/uploads]
 *
 * La carpeta contiene:
 *   talento.csv | talento.xlsx | talento.json
 *       codigo y nombre (obligatorias), categoria, genero, ciudad, provincia, estatura (cm),
 *       talla, medidas, calzado, ojos, cabello, idiomas, especialidades, experiencia,
 *       descripcion, tarifa, viaja, destacado y visible (sí o no), telefono, email y
 *       fotos_url (direcciones https:// separadas por espacios)
 *   fotos/<codigo>/*.jpg|png|webp   (por orden de nombre; la primera es la principal)
 *   contenido.json (opcional)       categorias, servicios, eventos, faqs, ajustes
 *
 * Con --check solo valida (npm run validate:talent).
 *
 * Genera seed.sql (solo para una instalación vacía: si ya hay algún perfil,
 * importarlo no cambia nada) y las fotos en WebP. seed.sql lleva teléfonos y correos: no
 * se sube a Git. Las fotos necesitan PHP (PHP_BIN o `php` en el PATH).
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  checkProfiles, decodeText, isEmail, isImageUrl, length, objectRows, parseCsv, readXlsx, SheetError, sheetRows, slugify,
  type SheetProfile, type SheetRow,
} from '../src/lib/hoja.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

function parseJson(bytes: Buffer, name: string): unknown {
  try {
    return JSON.parse(decodeText(bytes).replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new SheetError(`${name} no es un JSON válido: ${(error as Error).message}`)
  }
}

function uniqueSlug(name: string, fallback: string, taken: Set<string>): string {
  const base = slugify(name, fallback)
  let slug = base
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`
  taken.add(slug)
  return slug
}

/* Talento */

interface Profile extends SheetProfile {
  /** Rutas relativas a uploads/ o direcciones https://. */
  fotos: string[]
}

async function talentRows(input: string): Promise<SheetRow[]> {
  const names = readdirSync(input).filter((name) => /^talento\.(csv|xlsx|json)$/i.test(name))
  if (names.length !== 1) {
    throw new SheetError(`La carpeta debe tener un solo archivo talento.csv, talento.xlsx o talento.json (${input}).`)
  }
  const bytes = readFileSync(join(input, names[0]!))
  const extension = names[0]!.split('.').pop()!.toLowerCase()
  if (extension === 'json') {
    const list = parseJson(bytes, names[0]!)
    if (!Array.isArray(list)) throw new SheetError('talento.json debe ser una lista de perfiles.')
    return objectRows(list)
  }
  const { rows, unknown } = sheetRows(extension === 'xlsx' ? await readXlsx(bytes) : parseCsv(decodeText(bytes)))
  for (const name of unknown) console.warn(`Aviso: se ignora la columna "${name}".`)
  return rows
}

/** Valida todas las filas; si alguna falla, informa de todas y no carga nada. */
async function readProfiles(input: string): Promise<Profile[]> {
  const { profiles, errors } = checkProfiles(await talentRows(input))
  if (errors.length) throw new SheetError(errors.join('\n'))
  return profiles.map((profile) => ({ ...profile, fotos: [] }))
}

/* Fotos */

interface Photo {
  source: string
  folder: string
  name: string
}

/** Busca fotos/<codigo>/ de cada perfil; anota sus rutas finales y devuelve qué convertir. */
function findPhotos(input: string, profiles: Profile[]): Photo[] {
  const root = join(input, 'fotos')
  const folders = existsSync(root) ? readdirSync(root) : []
  for (const name of folders) {
    if (!profiles.some((p) => p.codigo === name)) console.warn(`Aviso: fotos/${name} no coincide con ningún código.`)
  }
  const photos: Photo[] = []
  for (const profile of profiles) {
    const files = folders.includes(profile.codigo) ? readdirSync(join(root, profile.codigo)) : []
    for (const file of files.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))) {
      if (!/\.(jpe?g|png|webp)$/i.test(file)) {
        console.warn(`Aviso: se ignora fotos/${profile.codigo}/${file} (solo JPEG, PNG o WebP).`)
        continue
      }
      const source = join(root, profile.codigo, file)
      // Nombre según el contenido: repetir la carga produce las mismas rutas.
      const name = createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 32) + '.webp'
      const folder = `talent/${profile.codigo}`
      if (profile.fotos.includes(`${folder}/${name}`)) continue // La misma foto dos veces.
      profile.fotos.push(`${folder}/${name}`)
      photos.push({ source, folder, name })
    }
    profile.fotos.push(...profile.fotos_url)
    if (!profile.fotos.length) console.warn(`Aviso: ${profile.codigo} no tiene fotos.`)
  }
  return photos
}

/** Convierte las fotos con el mismo código que las subidas (public/api/lib/images.php). */
function convertPhotos(photos: Photo[], uploads: string): void {
  if (!photos.length) return
  const php = process.env.PHP_BIN || 'php'
  const result = spawnSync(php, ['-d', 'memory_limit=512M', join(ROOT, 'scripts/seed-images.php')], {
    input: JSON.stringify({ uploads, photos }),
    encoding: 'utf8',
  })
  if (result.error) throw new SheetError(`No se pudo ejecutar PHP (${php}). Define PHP_BIN. ${result.error.message}`)
  if (result.status !== 0) throw new SheetError(`No se pudieron convertir las fotos.\n${result.stderr}${result.stdout}`)
}

/* Contenido del sitio */

interface Content {
  categorias: string[]
  servicios: { nombre: string; descripcion: string; inclusiones: string[]; tarifa: string; imagen: string }[]
  eventos: { nombre: string; imagen: string }[]
  faqs: { pregunta: string; respuesta: string }[]
  /** Ya validados; metricas, como JSON. */
  ajustes: Record<string, string | boolean>
}

const SETTINGS: Record<string, number> = {
  nombre_agencia: 120, whatsapp: 30, correo: 190, telefono: 30, direccion: 190, instagram: 255,
  facebook: 255, tiktok: 255, hero_titulo: 160, hero_texto: 5000, hero_imagen: 255,
  sobre_texto: 5000, sectores: 500, privacidad: 60000, terminos: 60000, seo_titulo: 70, seo_descripcion: 200,
}

const contentError = (message: string) => new SheetError(`contenido.json: ${message}`)

function textField(value: unknown, label: string, max: number, required = false): string {
  if (value !== undefined && typeof value !== 'string') throw contentError(`${label} debe ser un texto.`)
  const clean = (value ?? '').trim()
  if (required && !clean) throw contentError(`falta ${label}.`)
  if (length(clean) > max) throw contentError(`${label} admite como máximo ${max} caracteres.`)
  return clean
}

function listField(value: unknown, label: string, max = Infinity): any[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > max) {
    const limit = max === Infinity ? '' : ` de como máximo ${max} elementos`
    throw contentError(`${label} debe ser una lista${limit}.`)
  }
  return value
}

/** Foto del sitio: aquí solo direcciones https:// (las propias se suben desde el panel). */
function imageField(value: unknown, label: string, required = false): string {
  const url = textField(value, label, 255, required)
  if (url && !isImageUrl(url)) throw contentError(`${label}: escribe una dirección que empiece por https://.`)
  return url
}

/** Las mismas reglas que PUT settings.php. */
function readSettings(raw: unknown): Record<string, string | boolean> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw contentError('ajustes debe ser un objeto.')
  const settings: Record<string, string | boolean> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'mostrar_tarifas') {
      if (typeof value !== 'boolean') throw contentError('mostrar_tarifas debe ser true o false.')
      settings[key] = value
    } else if (key === 'metricas') {
      const metrics = listField(value, 'metricas', 12).map((metric) => ({
        etiqueta: textField(metric?.etiqueta, 'la etiqueta de metricas', 60, true),
        valor: textField(metric?.valor, 'el valor de metricas', 20, true),
      }))
      settings[key] = JSON.stringify(metrics)
    } else if (Object.hasOwn(SETTINGS, key)) {
      const text = textField(value, key, SETTINGS[key]!)
      if (text) {
        if (key === 'correo' && !isEmail(text)) throw contentError('correo no es un correo válido.')
        if ((key === 'whatsapp' || key === 'telefono') && !/^[0-9 +()-]+$/.test(text)) {
          throw contentError(`${key}: solo dígitos, espacios y + ( ) -.`)
        }
        if (['instagram', 'facebook', 'tiktok'].includes(key) && !/^https?:\/\/[^\s<>"\\/?#][^\s<>"\\]*$/i.test(text)) {
          throw contentError(`${key}: escribe la dirección completa, con http:// o https://.`)
        }
        if (key === 'hero_imagen') imageField(text, key)
      }
      settings[key] = text
    } else {
      throw contentError(`ajuste desconocido "${key}".`)
    }
  }
  return settings
}

function readContent(input: string): Content {
  const file = join(input, 'contenido.json')
  const raw: any = existsSync(file) ? parseJson(readFileSync(file), 'contenido.json') : {}
  return {
    categorias: listField(raw?.categorias, 'categorias').map((name) =>
      textField(name, 'el nombre de una categoría', 80, true),
    ),
    servicios: listField(raw?.servicios, 'servicios').map((service) => ({
      nombre: textField(service?.nombre, 'el nombre de un servicio', 120, true),
      descripcion: textField(service?.descripcion, 'la descripción de un servicio', 5000),
      inclusiones: listField(service?.inclusiones, 'inclusiones', 12).map((item) =>
        textField(item, 'una de las inclusiones', 120, true),
      ),
      tarifa: textField(service?.tarifa, 'la tarifa de un servicio', 80),
      imagen: imageField(service?.imagen, 'la imagen de un servicio'),
    })),
    eventos: listField(raw?.eventos, 'eventos').map((event) => ({
      nombre: textField(event?.nombre, 'el nombre de un evento', 120, true),
      imagen: imageField(event?.imagen, 'la imagen de un evento', true),
    })),
    faqs: listField(raw?.faqs, 'faqs', 50).map((faq) => ({
      pregunta: textField(faq?.pregunta, 'una pregunta de faqs', 255, true),
      respuesta: textField(faq?.respuesta, 'una respuesta de faqs', 5000, true),
    })),
    ajustes: readSettings(raw?.ajustes ?? {}),
  }
}

/* SQL */

const quote = (value: string) => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "''").replaceAll('\0', '\\0')}'`

/** Se calcula una vez, antes de insertar: 1 solo si todavía no hay ningún perfil. */
const EMPTY = '@instalacion_vacia = 1'

/** INSERT que solo actúa en una instalación vacía y no repite filas ya creadas. */
const insertMissing = (table: string, row: Record<string, string | number>, exists: string) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')})\n` +
  `  SELECT ${Object.values(row).join(', ')} FROM DUAL\n` +
  `  WHERE ${EMPTY} AND NOT EXISTS (SELECT 1 FROM ${table} WHERE ${exists});`

function settingsSql(settings: Content['ajustes']): string[] {
  const set = Object.entries(settings).map(
    ([key, value]) => `${key} = ${typeof value === 'boolean' ? Number(value) : quote(value)}`,
  )
  // Tampoco pisa una agencia ya configurada en el panel antes de importar.
  return set.length
    ? [`UPDATE settings SET ${set.join(', ')}\n  WHERE id = 1 AND nombre_agencia = '' AND ${EMPTY};`]
    : []
}

function buildSql(profiles: Profile[], content: Content): string {
  const statements: string[] = []

  const categories = new Map<string, string>()
  for (const name of [...content.categorias, ...profiles.map((p) => p.categoria).filter(Boolean)]) {
    const key = slugify(name, name)
    if (!categories.has(key)) categories.set(key, name)
  }
  const categorySlugs = new Set<string>()
  for (const [i, name] of [...categories.values()].entries()) {
    const slug = uniqueSlug(name, 'categoria', categorySlugs)
    statements.push(
      insertMissing('categories', { nombre: quote(name), slug: quote(slug), orden: i + 1 }, `nombre = ${quote(name)}`),
    )
  }

  const slugs = new Set<string>()
  for (const [i, profile] of profiles.entries()) {
    const codigo = quote(profile.codigo)
    const category = profile.categoria && categories.get(slugify(profile.categoria, profile.categoria))!
    statements.push(
      insertMissing(
        'talent',
        {
          codigo,
          slug: quote(uniqueSlug(profile.nombre, 'perfil', slugs)),
          nombre: quote(profile.nombre),
          categoria_id: category ? `(SELECT id FROM categories WHERE nombre = ${quote(category)})` : 'NULL',
          ciudad: quote(profile.ciudad),
          estatura: profile.estatura ?? 'NULL',
          provincia: quote(profile.provincia),
          idiomas: quote(profile.idiomas),
          medidas: quote(profile.medidas),
          genero: quote(profile.genero),
          talla: quote(profile.talla),
          calzado: quote(profile.calzado),
          ojos: quote(profile.ojos),
          cabello: quote(profile.cabello),
          especialidades: quote(profile.especialidades),
          experiencia: quote(profile.experiencia),
          descripcion: quote(profile.descripcion),
          tarifa: quote(profile.tarifa),
          viaja: Number(profile.viaja),
          destacado: Number(profile.destacado),
          visible: Number(profile.visible),
          orden: i + 1,
        },
        `codigo = ${codigo}`,
      ),
    )
    if (profile.telefono || profile.email) {
      statements.push(
        'INSERT INTO talent_private (talent_id, telefono, email)\n' +
          `  SELECT id, ${quote(profile.telefono)}, ${quote(profile.email)} FROM talent WHERE codigo = ${codigo}\n` +
          `  AND ${EMPTY} AND NOT EXISTS (SELECT 1 FROM talent_private p WHERE p.talent_id = talent.id);`,
      )
    }
    if (profile.fotos.length) {
      const rows = profile.fotos
        .map((path, n) => `SELECT ${quote(path)} AS archivo, ${n === 0 ? 1 : 0} AS principal, ${n + 1} AS orden`)
        .join('\n    UNION ALL ')
      statements.push(
        'INSERT INTO photos (talent_id, archivo, principal, orden)\n' +
          `  SELECT t.id, f.archivo, f.principal, f.orden FROM talent t JOIN (\n    ${rows}\n  ) f\n` +
          `  WHERE t.codigo = ${codigo} AND ${EMPTY} AND NOT EXISTS (SELECT 1 FROM photos p WHERE p.talent_id = t.id);`,
      )
    }
  }

  for (const [i, service] of content.servicios.entries()) {
    const nombre = quote(service.nombre)
    statements.push(
      insertMissing(
        'services',
        {
          nombre,
          descripcion: quote(service.descripcion),
          inclusiones: quote(JSON.stringify(service.inclusiones)),
          tarifa: quote(service.tarifa),
          imagen: service.imagen ? quote(service.imagen) : 'NULL',
          orden: i + 1,
        },
        `nombre = ${nombre}`,
      ),
    )
  }
  for (const [i, event] of content.eventos.entries()) {
    const nombre = quote(event.nombre)
    statements.push(insertMissing('events', { nombre, imagen: quote(event.imagen), orden: i + 1 }, `nombre = ${nombre}`))
  }
  for (const [i, faq] of content.faqs.entries()) {
    const pregunta = quote(faq.pregunta)
    statements.push(
      insertMissing('faqs', { pregunta, respuesta: quote(faq.respuesta), orden: i + 1 }, `pregunta = ${pregunta}`),
    )
  }
  statements.push(...settingsSql(content.ajustes))

  return [
    '-- Generado por `npm run seed`. Solo para una instalación vacía (después de schema.sql):',
    '-- si ya hay algún perfil, importarlo no cambia nada.',
    '-- Contiene datos de contacto: no subir a Git.',
    'SET NAMES utf8mb4;',
    "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';",
    'START TRANSACTION;',
    'SET @instalacion_vacia := (SELECT COUNT(*) = 0 FROM talent);',
    ...statements,
    'COMMIT;',
    '',
  ].join('\n')
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', default: join(ROOT, 'database/seed.sql') },
      uploads: { type: 'string', default: join(ROOT, 'public/uploads') },
      check: { type: 'boolean', default: false },
    },
  })
  if (positionals.length !== 1) throw new SheetError('Uso: npm run seed -- <carpeta>')
  const input = resolve(positionals[0]!)

  // Primero se valida todo; solo después se escribe algo.
  const profiles = await readProfiles(input)
  const content = readContent(input)
  const photos = findPhotos(input, profiles)
  if (values.check) {
    console.log(`Datos correctos: ${profiles.length} perfiles, ${photos.length} fotos por convertir y ${content.servicios.length} servicios.`)
    return
  }
  const sql = buildSql(profiles, content)
  convertPhotos(photos, resolve(values.uploads))
  writeFileSync(values.out, sql)
  console.log(`Listo: ${profiles.length} perfiles y ${photos.length} fotos.\nSQL: ${values.out}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    if (!(error instanceof SheetError || error instanceof SyntaxError)) throw error
    console.error(error.message)
    process.exitCode = 1
  }
}
