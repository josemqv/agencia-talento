/**
 * Carga inicial: npm run seed -- <carpeta> [--out database/seed.sql] [--uploads public/uploads]
 *
 * La carpeta contiene:
 *   talento.csv | talento.xlsx | talento.json
 *       codigo, nombre, categoria, ciudad, estatura, descripcion, telefono, email
 *   fotos/<codigo>/*.jpg|png|webp   (por orden de nombre; la primera es la principal)
 *   contenido.json (opcional)       categorias, servicios, faqs, ajustes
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
import { inflateRawSync } from 'node:zlib'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const COLUMNS = [
  'codigo', 'nombre', 'categoria', 'ciudad', 'estatura', 'descripcion', 'telefono', 'email', 'provincia', 'idiomas', 'medidas',
]

/** Error de los datos de entrada: se muestra sin traza. */
class SeedError extends Error {}

/* Lectura de los formatos de entrada: todos acaban en filas de celdas de texto. */

export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // El "CSV" (no UTF-8) de Excel en Windows.
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** CSV con ; , o tabulador (según la primera línea), comillas y campos de varias líneas. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const header = source.split('\n', 1)[0]!.replace(/"[^"]*"/g, '')
  const delimiter = [';', ',', '\t'].reduce((best, next) =>
    header.split(next).length > header.split(best).length ? next : best,
  )
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let openedAt = 0
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!
    if (char === '\n') line++
    if (quoted) {
      if (char !== '"') cell += char
      else if (source[i + 1] === '"') cell += source[++i]
      else quoted = false
    } else if (char === '"' && cell === '') {
      quoted = true
      openedAt = line
    } else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      rows.push([...row, cell])
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  if (quoted) throw new SeedError(`CSV: línea ${openedAt}: hay comillas sin cerrar.`)
  if (cell !== '' || row.length) rows.push([...row, cell])
  return rows
}

/** Archivos de un ZIP, leídos de su directorio central. */
function unzip(zip: Buffer): (name: string) => string | undefined {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new SeedError('El archivo .xlsx no es válido.')
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  let at = zip.readUInt32LE(end + 16)
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameLength = zip.readUInt16LE(at + 28)
    entries.set(zip.toString('utf8', at + 46, at + 46 + nameLength), {
      method: zip.readUInt16LE(at + 10),
      size: zip.readUInt32LE(at + 20),
      offset: zip.readUInt32LE(at + 42),
    })
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
  }
  return (name) => {
    const entry = entries.get(name)
    if (!entry) return undefined
    const start = entry.offset + 30 + zip.readUInt16LE(entry.offset + 26) + zip.readUInt16LE(entry.offset + 28)
    const data = zip.subarray(start, start + entry.size)
    return (entry.method === 0 ? data : inflateRawSync(data)).toString('utf8')
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const xmlText = (text: string) =>
  text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, entity: string) => {
    if (entity[0] !== '#') return ENTITIES[entity] ?? whole
    return String.fromCodePoint(Number(entity[1] === 'x' ? `0${entity.slice(1)}` : entity.slice(1)))
  })

/** Elementos <tag> de un XML (sin anidar), como [atributos, contenido]. */
const elements = (xml: string, tag: string): [string, string][] =>
  [...xml.matchAll(new RegExp(`<${tag}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((match) => [
    match[1]!,
    match[2] ?? '',
  ])

const attribute = (attributes: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1]

/** Texto de un <si> o <is>: junta los fragmentos con formato y omite la fonética. */
const richText = (xml: string) =>
  elements(xml.replace(/<rPh[\s\S]*?<\/rPh>/g, ''), 't')
    .map(([, text]) => xmlText(text))
    .join('')

const DAMAGED = 'El archivo .xlsx está dañado o no es válido. Ábrelo en Excel y vuelve a guardarlo, o expórtalo como CSV.'

/** Excel guarda como _xHHHH_ los caracteres que el XML no admite (p. ej. _x000D_). */
const excelText = (text: string) =>
  text.replace(/_x([0-9a-f]{4})_/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/\r\n?/g, '\n')

/**
 * Por cada estilo de celda, las cifras de un formato de ceros ("000"): así el
 * código 7 que Excel muestra como 007 sigue siendo 007.
 */
function zeroPadding(styles: string): number[] {
  const formats = new Map(
    elements(styles, 'numFmt').map(([a]) => [attribute(a, 'numFmtId'), attribute(a, 'formatCode') ?? '']),
  )
  return elements(elements(styles, 'cellXfs')[0]?.[1] ?? '', 'xf').map(([a]) => {
    const format = formats.get(attribute(a, 'numFmtId')) ?? ''
    return /^0+$/.test(format) ? format.length : 0
  })
}

/** Primera hoja de un .xlsx. Las filas conservan su posición (las vacías quedan como []). */
export function readXlsx(file: Buffer): string[][] {
  try {
    return readSheet(file)
  } catch {
    // Cualquier fallo al descomprimir o recorrer el archivo es lo mismo para quien carga.
    throw new SeedError(DAMAGED)
  }
}

function readSheet(file: Buffer): string[][] {
  const read = unzip(file)
  // Sin prefijos de espacio de nombres en las etiquetas (<x:row> -> <row>).
  const xml = (name: string) => (read(name) ?? '').replace(/<(\/?)\w+:/g, '<$1')

  const firstSheet = elements(xml('xl/workbook.xml'), 'sheet')[0]?.[0] ?? ''
  const id = attribute(firstSheet, 'r:id')
  const target = elements(xml('xl/_rels/workbook.xml.rels'), 'Relationship')
    .map(([attributes]) => attributes)
    .find((attributes) => attribute(attributes, 'Id') === id)
  const path = target && attribute(target, 'Target')
  const sheet = path ? xml(path.startsWith('/') ? path.slice(1) : `xl/${path}`) : ''
  if (!/<\/sheetData>|<sheetData\s*\/>/.test(sheet)) throw new SeedError(DAMAGED)
  const shared = elements(xml('xl/sharedStrings.xml'), 'si').map(([, content]) => richText(content))
  const padding = zeroPadding(xml('xl/styles.xml'))

  const rows: string[][] = []
  for (const [rowAttributes, content] of elements(sheet, 'row')) {
    const row: string[] = []
    for (const [attributes, cell] of elements(content, 'c')) {
      const letters = /^[A-Z]+/.exec(attribute(attributes, 'r') ?? '')?.[0]
      const column = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length
      const type = attribute(attributes, 't')
      let value = xmlText(elements(cell, 'v')[0]?.[1] ?? '')
      if (type === 's') value = shared[Number(value)] ?? ''
      else if (type === 'inlineStr') value = richText(cell)
      else if (type === 'e' && value === '#N/A') value = ''
      else if ((!type || type === 'n') && value !== '' && Number.isFinite(Number(value))) {
        // "101.0" o la notación científica de los números largos: como se escribió.
        value = String(Number(value)).padStart(padding[Number(attribute(attributes, 's') ?? 0)] ?? 0, '0')
      }
      row[column] = excelText(value)
    }
    const number = Number(attribute(rowAttributes, 'r') ?? rows.length + 1)
    while (rows.length < number - 1) rows.push([])
    rows.push(Array.from(row, (value) => value ?? ''))
  }
  return rows
}

/* Reglas compartidas con la API */

/** La misma regla que slugify() en public/api/lib/content.php. */
function slugify(text: string, fallback: string): string {
  const accents: Record<string, string> = { ø: 'o', ß: 'ss', æ: 'ae', œ: 'oe' }
  for (const [letter, plain] of Object.entries({
    a: 'áàäâãå', e: 'éèëê', i: 'íìïî', o: 'óòöôõ', u: 'úùüû', n: 'ñ', c: 'ç', y: 'ýÿ',
  })) {
    for (const accented of plain) accents[accented] = letter
  }
  const slug = [...text.toLowerCase()]
    .map((char) => accents[char] ?? char)
    .join('')
    .replace(/\p{Mn}+/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90)
    .replace(/-$/, '')
  return slug || fallback
}

function uniqueSlug(name: string, fallback: string, taken: Set<string>): string {
  const base = slugify(name, fallback)
  let slug = base
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`
  taken.add(slug)
  return slug
}

/** Equivale en la práctica a FILTER_VALIDATE_EMAIL de PHP, que usa la API. */
const isEmail = (value: string) => {
  const atom = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+"
  const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
  return new RegExp(`^(?=[^@]{1,64}@)${atom}(?:\\.${atom})*@${label}(?:\\.${label})+$`, 'i').test(value)
}

/** Las celdas con #N/A (fórmulas sin resultado) cuentan como vacías. */
const cellValue = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text === '#N/A' ? '' : text
}
const length = (value: string) => [...value].length

function parseJson(bytes: Buffer, name: string): unknown {
  try {
    return JSON.parse(decodeText(bytes).replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new SeedError(`${name} no es un JSON válido: ${(error as Error).message}`)
  }
}

/* Talento */

interface Profile {
  codigo: string
  nombre: string
  categoria: string
  ciudad: string
  estatura: number | null
  provincia: string
  idiomas: string
  medidas: string
  descripcion: string
  telefono: string
  email: string
  /** Rutas relativas a uploads/. */
  fotos: string[]
}

/** Filas con su número en la hoja (la cabecera es la 1) y sus valores por columna. */
function talentRows(input: string): { number: number; values: Record<string, string> }[] {
  const names = readdirSync(input).filter((name) => /^talento\.(csv|xlsx|json)$/i.test(name))
  if (names.length !== 1) {
    throw new SeedError(`La carpeta debe tener un solo archivo talento.csv, talento.xlsx o talento.json (${input}).`)
  }
  const bytes = readFileSync(join(input, names[0]!))
  const extension = names[0]!.split('.').pop()!.toLowerCase()

  if (extension === 'json') {
    const list = parseJson(bytes, names[0]!)
    if (!Array.isArray(list)) throw new SeedError('talento.json debe ser una lista de perfiles.')
    return list.map((item, i) => ({
      number: i + 1,
      values: Object.fromEntries(Object.entries(item ?? {}).map(([key, value]) => [key, cellValue(value)])),
    }))
  }

  const [header = [], ...rows] = extension === 'xlsx' ? readXlsx(bytes) : parseCsv(decodeText(bytes))
  const columns = header.map((name) => slugify(name, ''))
  for (const required of ['codigo', 'nombre']) {
    if (!columns.includes(required)) throw new SeedError(`Falta la columna ${required} en ${names[0]}.`)
  }
  for (const [i, column] of columns.entries()) {
    if (column && !COLUMNS.includes(column)) console.warn(`Aviso: se ignora la columna "${header[i]}".`)
  }
  return rows
    .map((row, i) => ({
      number: i + 2,
      values: Object.fromEntries(columns.map((column, j) => [column, cellValue(row[j])])),
    }))
    .filter(({ values }) => Object.values(values).some(Boolean))
}

/** Valida todas las filas; si alguna falla, informa de todas y no carga nada. */
function readProfiles(input: string): Profile[] {
  const errors: string[] = []
  const codes = new Set<string>()
  const profiles = talentRows(input).map(({ number, values }) => {
    const error = (message: string) => errors.push(`Fila ${number}: ${message}`)
    const text = (column: string, max: number) => {
      const value = values[column] ?? ''
      if (length(value) > max) error(`${column} admite como máximo ${max} caracteres.`)
      return value
    }
    const codigo = values.codigo ?? ''
    if (!codigo) error('falta el código.')
    else if (!/^[A-Za-z0-9_-]{1,40}$/.test(codigo)) {
      error(`código "${codigo}" no válido (1 a 40 letras sin tildes, números, - o _).`)
    } else if (codes.has(codigo.toLowerCase())) error(`código "${codigo}" repetido.`)
    codes.add(codigo.toLowerCase())

    const nombre = text('nombre', 120)
    if (!nombre) error('falta el nombre.')

    const height = values.estatura ?? ''
    const estatura = height ? Number(height) : null
    if (estatura !== null && !(Number.isInteger(estatura) && estatura >= 50 && estatura <= 250)) {
      error(`estatura "${height}" no válida: en centímetros, entre 50 y 250.`)
    }
    const email = text('email', 190)
    if (email && !isEmail(email)) error(`email "${email}" no válido.`)

    return {
      codigo,
      nombre,
      categoria: text('categoria', 80),
      ciudad: text('ciudad', 80),
      estatura,
      provincia: text('provincia', 40),
      idiomas: text('idiomas', 120),
      medidas: text('medidas', 80),
      descripcion: text('descripcion', 5000),
      telefono: text('telefono', 40),
      email,
      fotos: [],
    }
  })
  if (errors.length) throw new SeedError(errors.join('\n'))
  return profiles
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
  if (result.error) throw new SeedError(`No se pudo ejecutar PHP (${php}). Define PHP_BIN. ${result.error.message}`)
  if (result.status !== 0) throw new SeedError(`No se pudieron convertir las fotos.\n${result.stderr}${result.stdout}`)
}

/* Contenido del sitio */

interface Content {
  categorias: string[]
  servicios: { nombre: string; descripcion: string; tarifa: string }[]
  faqs: { pregunta: string; respuesta: string }[]
  /** Ya validados; metricas, como JSON. */
  ajustes: Record<string, string | boolean>
}

const SETTINGS: Record<string, number> = {
  nombre_agencia: 120, whatsapp: 30, correo: 190, telefono: 30, direccion: 190, instagram: 255,
  facebook: 255, tiktok: 255, hero_titulo: 160, hero_texto: 5000, sobre_texto: 5000,
}

const contentError = (message: string) => new SeedError(`contenido.json: ${message}`)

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
      tarifa: textField(service?.tarifa, 'la tarifa de un servicio', 80),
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
          descripcion: quote(profile.descripcion),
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
        { nombre, descripcion: quote(service.descripcion), tarifa: quote(service.tarifa), orden: i + 1 },
        `nombre = ${nombre}`,
      ),
    )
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

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', default: join(ROOT, 'database/seed.sql') },
      uploads: { type: 'string', default: join(ROOT, 'public/uploads') },
    },
  })
  if (positionals.length !== 1) throw new SeedError('Uso: npm run seed -- <carpeta>')
  const input = resolve(positionals[0]!)

  // Primero se valida todo; solo después se escribe algo.
  const profiles = readProfiles(input)
  const content = readContent(input)
  const photos = findPhotos(input, profiles)
  const sql = buildSql(profiles, content)
  convertPhotos(photos, resolve(values.uploads))
  writeFileSync(values.out, sql)
  console.log(`Listo: ${profiles.length} perfiles y ${photos.length} fotos.\nSQL: ${values.out}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    if (!(error instanceof SeedError || error instanceof SyntaxError)) throw error
    console.error(error.message)
    process.exitCode = 1
  }
}
