// Lectura de las hojas de perfiles (CSV y Excel) y sus reglas. Lo usan la carga
// inicial (scripts/seed-from-assets.ts, en Node) y el importador del panel (en el
// navegador): por eso solo emplea API que existen en los dos sitios.

/** Error de los datos de entrada: el mensaje se muestra tal cual. */
export class SheetError extends Error {}

/* Formatos: todos acaban en filas de celdas de texto. */

export function decodeText(bytes: Uint8Array): string {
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
  if (quoted) throw new SheetError(`CSV: línea ${openedAt}: hay comillas sin cerrar.`)
  if (cell !== '' || row.length) rows.push([...row, cell])
  return rows
}

/** Descomprime "deflate" sin cabecera (el método de los ZIP). */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(data as BufferSource)
      controller.close()
    },
  })
  const reader = source.pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks: Uint8Array[] = []
  for (let part = await reader.read(); !part.done; part = await reader.read()) chunks.push(part.value)
  const whole = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0))
  let at = 0
  for (const chunk of chunks) {
    whole.set(chunk, at)
    at += chunk.length
  }
  return whole
}

/** Archivos de un ZIP, leídos de su directorio central. */
function unzip(zip: Uint8Array): (name: string) => Promise<string | undefined> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  const text = (from: number, to: number) => new TextDecoder().decode(zip.subarray(from, to))
  let end = zip.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new SheetError(DAMAGED)
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  let at = view.getUint32(end + 16, true)
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const nameLength = view.getUint16(at + 28, true)
    entries.set(text(at + 46, at + 46 + nameLength), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    })
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return async (name) => {
    const entry = entries.get(name)
    if (!entry) return undefined
    const { offset } = entry
    const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true)
    const data = zip.subarray(start, start + entry.size)
    return new TextDecoder().decode(entry.method === 0 ? data : await inflate(data))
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
export async function readXlsx(file: Uint8Array): Promise<string[][]> {
  try {
    return await readSheet(file)
  } catch {
    // Cualquier fallo al descomprimir o recorrer el archivo es lo mismo para quien carga.
    throw new SheetError(DAMAGED)
  }
}

async function readSheet(file: Uint8Array): Promise<string[][]> {
  const read = unzip(file)
  // Sin prefijos de espacio de nombres en las etiquetas (<x:row> -> <row>).
  const xml = async (name: string) => ((await read(name)) ?? '').replace(/<(\/?)\w+:/g, '<$1')

  const firstSheet = elements(await xml('xl/workbook.xml'), 'sheet')[0]?.[0] ?? ''
  const id = attribute(firstSheet, 'r:id')
  const target = elements(await xml('xl/_rels/workbook.xml.rels'), 'Relationship')
    .map(([attributes]) => attributes)
    .find((attributes) => attribute(attributes, 'Id') === id)
  const path = target && attribute(target, 'Target')
  const sheet = path ? await xml(path.startsWith('/') ? path.slice(1) : `xl/${path}`) : ''
  if (!/<\/sheetData>|<sheetData\s*\/>/.test(sheet)) throw new SheetError(DAMAGED)
  const shared = elements(await xml('xl/sharedStrings.xml'), 'si').map(([, content]) => richText(content))
  const padding = zeroPadding(await xml('xl/styles.xml'))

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

const ACCENTS: Record<string, string> = { ø: 'o', ß: 'ss', æ: 'ae', œ: 'oe' }
for (const [letter, accented] of Object.entries({
  a: 'áàäâãå', e: 'éèëê', i: 'íìïî', o: 'óòöôõ', u: 'úùüû', n: 'ñ', c: 'ç', y: 'ýÿ',
})) {
  for (const char of accented) ACCENTS[char] = letter
}

/** La misma regla que slugify() en public/api/lib/content.php. */
export function slugify(text: string, fallback: string): string {
  const slug = [...text.toLowerCase()]
    .map((char) => ACCENTS[char] ?? char)
    .join('')
    .replace(/\p{Mn}+/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90)
    .replace(/-$/, '')
  return slug || fallback
}

/** Equivale en la práctica a FILTER_VALIDATE_EMAIL de PHP, que usa la API. */
export const isEmail = (value: string) => {
  const atom = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+"
  const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
  return new RegExp(`^(?=[^@]{1,64}@)${atom}(?:\\.${atom})*@${label}(?:\\.${label})+$`, 'i').test(value)
}

/** Las celdas con #N/A (fórmulas sin resultado) cuentan como vacías. */
const cellValue = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text === '#N/A' ? '' : text
}

/** Caracteres, no unidades UTF-16: como mb_strlen() en la API. */
export const length = (value: string) => [...value].length

/* Perfiles */

/** Columnas de texto y su máximo de caracteres. */
const TEXTS = {
  nombre: 120, categoria: 80, ciudad: 80, provincia: 40, idiomas: 120, medidas: 80, genero: 20, talla: 20, calzado: 20,
  ojos: 40, cabello: 40, especialidades: 255, experiencia: 5000, descripcion: 5000, tarifa: 80, telefono: 40, email: 190,
} as const

/** Columnas de sí o no y su valor cuando la celda está vacía. */
const FLAGS = { viaja: false, destacado: false, visible: true } as const

/** Columnas que se reconocen; `codigo` y `nombre` son obligatorias. */
export const COLUMNS = ['codigo', 'estatura', ...Object.keys(TEXTS), ...Object.keys(FLAGS), 'fotos_url']

export type SheetProfile = { [K in keyof typeof TEXTS]: string } & { [K in keyof typeof FLAGS]: boolean } & {
  codigo: string
  estatura: number | null
  /** Direcciones https:// de la columna fotos_url. */
  fotos_url: string[]
}

export interface SheetRow {
  /** Número de la fila en la hoja (la cabecera es la 1). */
  number: number
  values: Record<string, string>
}

/** Filas con sus valores por columna; las vacías se omiten. */
export function sheetRows([header = [], ...rows]: string[][]): { rows: SheetRow[]; columns: string[]; unknown: string[] } {
  // slugify separa con "-": fotos_url se escribe con "_".
  const names = header.map((name) => slugify(name, '').replaceAll('-', '_'))
  for (const required of ['codigo', 'nombre']) {
    if (!names.includes(required)) throw new SheetError(`Falta la columna ${required}.`)
  }
  return {
    columns: names.filter((name) => COLUMNS.includes(name)),
    unknown: header.filter((_, i) => names[i] && !COLUMNS.includes(names[i])),
    rows: rows
      .map((row, i) => ({
        number: i + 2,
        values: Object.fromEntries(names.map((name, j) => [name, cellValue(row[j])])),
      }))
      .filter(({ values }) => Object.values(values).some(Boolean)),
  }
}

/** Lo mismo desde una lista de objetos (talento.json). */
export const objectRows = (list: unknown[]): SheetRow[] =>
  list.map((item, i) => ({
    number: i + 1,
    values: Object.fromEntries(Object.entries(item ?? {}).map(([key, value]) => [key, cellValue(value)])),
  }))

const YES = ['si', 'x', '1', 'true', 'verdadero', 'yes']
const NO = ['no', '0', 'false', 'falso']

/** Valida todas las filas y devuelve todos los errores, cada uno con su número de fila. */
export function checkProfiles(rows: SheetRow[]): { profiles: SheetProfile[]; errors: string[] } {
  const errors: string[] = []
  const codes = new Set<string>()
  const profiles = rows.map(({ number, values }) => {
    const error = (message: string) => errors.push(`Fila ${number}: ${message}`)
    const codigo = values.codigo ?? ''
    if (!codigo) error('falta el código.')
    else if (!/^[A-Za-z0-9_-]{1,40}$/.test(codigo)) {
      error(`código "${codigo}" no válido (1 a 40 letras sin tildes, números, - o _).`)
    } else if (codes.has(codigo.toLowerCase())) error(`código "${codigo}" repetido.`)
    codes.add(codigo.toLowerCase())

    const texts = Object.fromEntries(
      Object.entries(TEXTS).map(([column, max]) => {
        const value = values[column] ?? ''
        if (length(value) > max) error(`${column} admite como máximo ${max} caracteres.`)
        return [column, value]
      }),
    ) as { [K in keyof typeof TEXTS]: string }
    if (!texts.nombre) error('falta el nombre.')
    if (texts.email && !isEmail(texts.email)) error(`email "${texts.email}" no válido.`)

    const height = values.estatura ?? ''
    const estatura = height ? Number(height) : null
    if (estatura !== null && !(Number.isInteger(estatura) && estatura >= 50 && estatura <= 250)) {
      error(`estatura "${height}" no válida: en centímetros, entre 50 y 250.`)
    }

    const flags = Object.fromEntries(
      Object.entries(FLAGS).map(([column, empty]) => {
        const value = slugify(values[column] ?? '', '')
        if (value && !YES.includes(value) && !NO.includes(value)) error(`${column}: escribe sí o no.`)
        return [column, value ? YES.includes(value) : empty]
      }),
    ) as { [K in keyof typeof FLAGS]: boolean }

    const fotos_url = (values.fotos_url ?? '').split(/\s+/).filter(Boolean)
    if (fotos_url.length > 20 || !fotos_url.every(isImageUrl)) {
      error('fotos_url: hasta 20 direcciones https:// separadas por espacios.')
    }
    return { codigo, ...texts, estatura, ...flags, fotos_url }
  })
  return { profiles, errors }
}

/** Dirección externa de una foto, como las que admite la columna photos.archivo. */
export const isImageUrl = (value: string) => value.length <= 255 && /^https:\/\/[^\s"<>]+$/.test(value)
