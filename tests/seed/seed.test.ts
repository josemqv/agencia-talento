import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { decodeText, parseCsv, readXlsx } from '../../src/lib/hoja'
import { startApi, type TestApi } from '../api/setup'

const ROOT = resolve(import.meta.dirname, '../..')
const PHP = process.env.PHP_BIN || 'php'
const BOM = '﻿'

let api: TestApi
let dir: string
let png: Buffer

beforeAll(async () => {
  api = await startApi()
  png = execFileSync(PHP, ['-r', 'imagepng(imagecreatetruecolor(30, 40));'])
})
beforeEach(() => {
  api.reset()
  dir = mkdtempSync(join(tmpdir(), 'talento-seed-'))
})
afterAll(() => api?.stop())

/** Crea los archivos de una carpeta de carga y devuelve su ruta. */
function folder(files: Record<string, string | Buffer>): string {
  const input = join(dir, 'entrada')
  rmSync(input, { recursive: true, force: true })
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(input, name)), { recursive: true })
    writeFileSync(join(input, name), content)
  }
  return input
}

function seed(input: string) {
  const out = join(dir, 'seed.sql')
  const uploads = join(dir, 'uploads')
  const result = spawnSync(process.execPath, ['scripts/seed-from-assets.ts', input, '--out', out, '--uploads', uploads], {
    cwd: ROOT,
    encoding: 'utf8',
  })
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    uploads,
    sql: () => readFileSync(out, 'utf8'),
    written: existsSync(out),
  }
}

/** Ejecuta la carga, la importa sobre schema.sql y comprueba que termina bien. */
function load(input: string) {
  const run = seed(input)
  expect(run.status, run.output).toBe(0)
  api.sql(run.sql())
  return run
}

const count = (table: string) => Number(api.sql(`SELECT COUNT(*) FROM ${table}`)[0]![0])
const talent = async () => {
  api.createAdmin()
  const { client } = await api.login()
  return (await client.get('talent.php?admin=1')).data as any[]
}

const HEADER = 'codigo;nombre;categoria;ciudad;estatura;descripcion;telefono;email'

describe('lectura de CSV', () => {
  it('lee el de Excel: ";", BOM, tildes, comillas y saltos de línea dentro de un campo', () => {
    const rows = parseCsv(`${BOM}codigo;nombre;descripcion\r\nA1;"Peña; Núñez";"dice ""hola""\r\ny más"\r\n;;\r\n`)
    expect(rows).toEqual([
      ['codigo', 'nombre', 'descripcion'],
      ['A1', 'Peña; Núñez', 'dice "hola"\ny más'],
      ['', '', ''],
    ])
  })

  it('una comilla sin cerrar es un error con el número de línea', () => {
    expect(() => parseCsv('codigo;nombre\nA1;Ana\nA2;"Bea\nA3;Cris\n')).toThrow(/línea 3/i)
    const run = seed(folder({ 'talento.csv': 'codigo;nombre\nA1;"Ana\n' }))
    expect(run.status).not.toBe(0)
    expect(run.output).toMatch(/línea 2.*comillas/i)
    expect(run.written).toBe(false)
  })

  it('detecta la coma y el tabulador como separadores', () => {
    expect(parseCsv('a,b\n"1,5",2')).toEqual([['a', 'b'], ['1,5', '2']])
    expect(parseCsv('a\tb\n1\t2\n')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('decodifica UTF-8, UTF-16 y el Windows-1252 del CSV clásico de Excel', () => {
    for (const bytes of [
      Buffer.from(`${BOM}Peña`, 'utf8'),
      Buffer.from('Peña', 'utf8'),
      Buffer.from('Peña', 'latin1'),
      Buffer.from(`${BOM}Peña`, 'utf16le'),
    ]) {
      expect(decodeText(bytes)).toBe('Peña')
    }
  })
})

/** ZIP mínimo (deflate) para construir un .xlsx. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = deflateRawSync(content)
    const header = (size: number, signature: number, at: number) => {
      const buffer = Buffer.alloc(size)
      buffer.writeUInt32LE(signature, 0)
      buffer.writeUInt16LE(8, at)
      buffer.writeUInt32LE(crc32(content), at + 6)
      buffer.writeUInt32LE(data.length, at + 10)
      buffer.writeUInt32LE(Buffer.byteLength(content), at + 14)
      buffer.writeUInt16LE(Buffer.byteLength(name), at + 18)
      return buffer
    }
    const local = Buffer.concat([header(30, 0x04034b50, 8), Buffer.from(name), data])
    const entry = header(46, 0x02014b50, 10)
    entry.writeUInt32LE(offset, 42)
    locals.push(local)
    central.push(Buffer.concat([entry, Buffer.from(name)]))
    offset += local.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(central.length, 10)
  end.writeUInt32LE(Buffer.concat(central).length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...central, end])
}

const xlsx = () =>
  zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Hoja 1" sheetId="1" r:id="rId3"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="rId3" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml':
      '<sst><si><t>codigo</t></si><si><t>Nombre</t></si><si><t>Estatura</t></si>' +
      '<si><r><t>Pe&#241;a &amp; </t></r><r><t xml:space="preserve">Hijos </t></r></si><si><t>Teléfono</t></si></sst>',
    'xl/worksheets/sheet1.xml':
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>4</v></c></row>' +
      '<row r="3"><c r="A3" t="inlineStr"><is><t>X-1</t></is></c><c r="B3" t="s"><v>3</v></c><c r="C3" s="1"/><c r="D3"><v>3.001234567E9</v></c></row>' +
      '</sheetData></worksheet>',
  })

describe('otros formatos', () => {
  it('lee la primera hoja de un .xlsx, con filas y celdas vacías', async () => {
    expect(await readXlsx(xlsx())).toEqual([
      ['codigo', 'Nombre', 'Estatura', 'Teléfono'],
      [],
      ['X-1', 'Peña & Hijos ', '', '3001234567'],
    ])
  })

  it('carga un .xlsx', async () => {
    load(folder({ 'talento.xlsx': xlsx() }))
    expect(await talent()).toMatchObject([
      { codigo: 'X-1', nombre: 'Peña & Hijos', contacto: { telefono: '3001234567' } },
    ])
  })

  it('carga un .json', async () => {
    load(folder({ 'talento.json': JSON.stringify([{ codigo: 'J1', nombre: 'Ana', estatura: 170 }]) }))
    expect(await talent()).toMatchObject([{ codigo: 'J1', estatura: 170, categoria_id: null }])
  })
})

/** .xlsx de una hoja con los xml de filas, textos y estilos indicados. */
const book = (rows: string, strings: string[] = [], styles = '') =>
  zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="H" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': `<sst>${strings.map((text) => `<si><t>${text}</t></si>`).join('')}</sst>`,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
  })

const inline = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`

describe('rarezas de Excel', () => {
  it('decodifica _x000D_ y trata #N/A como vacío', async () => {
    const file = book(
      `<row r="1">${inline('A1', 'x')}</row>` +
        `<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="e"><v>#N/A</v></c>${inline('C2', 'a_x005F_x000D_b')}</row>`,
      ['uno_x000D_\ndos_x0009_tres'],
    )
    expect((await readXlsx(file))[1]).toEqual(['uno\ndos\ttres', '', 'a_x000D_b'])
  })

  it('#N/A escrito en la celda también queda vacío', async () => {
    load(folder({ 'talento.csv': `${HEADER}\nA1;Ana;#N/A;#N/A;#N/A;#N/A;;#N/A\n` }))
    expect(await talent()).toMatchObject([{ categoria_id: null, ciudad: '', estatura: null, contacto: { email: '' } }])
  })

  it('un código numérico sigue casando con su carpeta de fotos', async () => {
    const file = book(
      `<row r="1">${inline('A1', 'codigo')}${inline('B1', 'nombre')}</row>` +
        `<row r="2"><c r="A2"><v>101.0</v></c>${inline('B2', 'Ana')}</row>` +
        `<row r="3"><c r="A3" s="1"><v>7</v></c>${inline('B3', 'Bea')}</row>`,
      [],
      '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="000"/></numFmts>' +
        '<cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    )
    load(folder({ 'talento.xlsx': file, 'fotos/101/1.png': png, 'fotos/007/1.png': png }))
    const list = await talent()
    expect(list.map((t) => [t.codigo, t.fotos.length])).toEqual([['101', 1], ['007', 1]])
  })

  it.each([
    ['no es un ZIP', Buffer.from('esto no es un excel')],
    ['cortado', xlsx().subarray(0, 200)],
    ['con los datos comprimidos rotos', Buffer.from(xlsx()).fill(0xaa, 40, 90)],
    ['sin la hoja', zip({ 'xl/workbook.xml': '<workbook/>' })],
    ['con directorio falso', Buffer.concat([Buffer.alloc(10), Buffer.from([0x50, 0x4b, 0x05, 0x06]), Buffer.alloc(3)])],
  ])('un .xlsx dañado (%s) da un error claro', (_name, file) => {
    const run = seed(folder({ 'talento.xlsx': file }))
    expect(run.status).not.toBe(0)
    expect(run.output).toMatch(/xlsx.*(dañado|no es válido)/i)
    expect(run.output).not.toMatch(/\bat \w|node:/)
  })
})

describe('contenido.json', () => {
  const metric = { etiqueta: 'a', valor: '1' }

  it.each([
    ['instagram', { instagram: 'instagram.com/x' }],
    ['facebook', { facebook: 'javascript:alert(1)' }],
    ['tiktok', { tiktok: 'https://a b' }],
    ['correo', { correo: 'a..b@example.com' }],
    ['whatsapp', { whatsapp: '300abc' }],
    ['telefono', { telefono: '1'.repeat(31) }],
    ['nombre_agencia', { nombre_agencia: 5 }],
    ['mostrar_tarifas', { mostrar_tarifas: 'si' }],
    ['metricas', { metricas: metric }],
    ['metricas', { metricas: Array(13).fill(metric) }],
    ['metricas', { metricas: [{ etiqueta: 'a' }] }],
    ['metricas', { metricas: [{ etiqueta: 'a', valor: 'x'.repeat(21) }] }],
    ['metricas', { metricas: ['a'] }],
  ])('valida %s como la API: %j', (field, ajustes) => {
    const run = seed(folder({ 'talento.csv': HEADER, 'contenido.json': JSON.stringify({ ajustes }) }))
    expect(run.status).not.toBe(0)
    expect(run.output).toContain(field)
    expect(run.written).toBe(false)
  })

  it.each([
    ['{', /contenido\.json/],
    [JSON.stringify({ servicios: {} }), /servicios/],
    [JSON.stringify({ faqs: Array(51).fill({ pregunta: 'a', respuesta: 'b' }) }), /faqs/],
  ])('rechaza %s con un mensaje', (content, message) => {
    const run = seed(folder({ 'talento.csv': HEADER, 'contenido.json': content }))
    expect(run.status).not.toBe(0)
    expect(run.output).toMatch(message)
  })
})

describe('seed.sql', () => {
  const tricky = `O'Brien \\ "<b>"; -- ñ`

  it('importa sobre schema.sql con comillas y barras escapadas, contacto, categorías, slugs y fotos', async () => {
    const run = load(
      folder({
        'talento.csv': `${BOM}${HEADER}\r\n` +
          `A1;"${tricky.replaceAll('"', '""')}";Edecanes;Bogotá;170;"línea 1\nlínea 2";+57 300;a@example.com\r\n` +
          'A2;Ana Mora;edecanes;;;;;\r\n;;;;;;;\r\nA3;Ana Mora;Pasarela;;;;;\r\n',
        'fotos/A1/10.png': execFileSync(PHP, ['-r', 'imagepng(imagecreatetruecolor(31, 41));']),
        'fotos/A1/2.png': png,
      }),
    )
    const list = await talent()
    expect(list[0]).toMatchObject({
      codigo: 'A1',
      nombre: tricky,
      ciudad: 'Bogotá',
      estatura: 170,
      descripcion: 'línea 1\nlínea 2',
      visible: true,
      contacto: { telefono: '+57 300', email: 'a@example.com' },
    })
    expect(list.map((t) => t.slug)).toEqual(['o-brien-b-n', 'ana-mora', 'ana-mora-2'])
    expect(list.map((t) => t.categoria_id)).toEqual([list[0].categoria_id, list[0].categoria_id, expect.any(Number)])
    expect(count('categories')).toBe(2)

    // 2.png antes que 10.png; la primera es la principal.
    expect(list[0].fotos.map((p: any) => [p.principal, p.orden])).toEqual([
      [true, 1],
      [false, 2],
    ])
    for (const photo of list[0].fotos) {
      expect(photo.archivo).toMatch(/^talent\/A1\/[0-9a-f]{32}\.webp$/)
      expect(existsSync(join(run.uploads, photo.archivo))).toBe(true)
    }
    expect(existsSync(join(run.uploads, '.htaccess'))).toBe(true)
  })

  const snapshot = () =>
    ['categories', 'talent', 'talent_private', 'photos', 'services', 'faqs', 'settings'].map((table) =>
      api.sql(`SELECT * FROM ${table}`),
    )

  it('solo carga una instalación vacía: con perfiles, reimportar no cambia nada', () => {
    const input = folder({
      'talento.csv': `${HEADER}\nA1;Ana;Edecanes;;;;1;\nA2;Bea;Pasarela;;;;2;\n`,
      'contenido.json': JSON.stringify({
        servicios: [{ nombre: 'VIP' }],
        faqs: [{ pregunta: '¿Sí?', respuesta: 'Sí' }],
        ajustes: { nombre_agencia: 'Ejemplo' },
      }),
      'fotos/A1/1.png': png,
      'fotos/A2/1.png': png,
    })
    const run = load(input)
    expect(run.sql()).toMatch(/^--.*instalación vacía/im)
    // El panel edita y borra; hasta el nombre de la agencia vuelve a estar vacío.
    api.sql(
      "DELETE FROM talent WHERE codigo = 'A2'; DELETE FROM services; DELETE FROM faqs;" +
        "DELETE FROM photos; DELETE FROM talent_private; DELETE FROM categories WHERE nombre = 'Pasarela';" +
        "UPDATE settings SET nombre_agencia = '', correo = 'otro@example.com'",
    )
    const before = snapshot()
    api.sql(run.sql())
    expect(snapshot()).toEqual(before)
  })

  it('importarlo dos veces no duplica nada ni pisa ajustes ya editados', () => {
    const input = folder({
      'talento.csv': `${HEADER}\nA1;Ana;Edecanes;;;;1;\n`,
      'contenido.json': JSON.stringify({
        servicios: [{ nombre: "Protocolo 'VIP'" }],
        faqs: [{ pregunta: '¿Sí?', respuesta: 'Sí' }],
        ajustes: { nombre_agencia: 'Ejemplo', metricas: [{ etiqueta: 'a', valor: '1' }] },
      }),
      'fotos/A1/1.png': png,
    })
    const run = load(input)
    api.sql("UPDATE settings SET nombre_agencia = 'Editada'")
    api.sql(run.sql())
    for (const table of ['categories', 'talent', 'talent_private', 'photos', 'services', 'faqs']) {
      expect(count(table), table).toBe(1)
    }
    expect(api.sql('SELECT nombre_agencia FROM settings')[0]![0]).toBe('Editada')
  })

  it.each([
    ['falta el código', ';Sin código;;;;;;'],
    ['código', '../x;Ana;;;;;;'],
    ['falta el nombre', 'B1;;;;;;;'],
    ['repetido', 'a1;Otra;;;;;;'],
    ['estatura', 'B1;Bea;;;1,70;;;'],
    ['email', 'B1;Bea;;;;;;malo'],
    ['ciudad', `B1;Bea;;${'x'.repeat(81)};;;;`],
  ])('una fila con error (%s) se informa con su número y detiene la carga', (message, row) => {
    const run = seed(folder({ 'talento.csv': `${HEADER}\nA1;Ana;;;;;;\n${row}\n`, 'fotos/A1/1.png': png }))
    expect(run.status).not.toBe(0)
    expect(run.output.toLowerCase()).toContain('fila 3')
    expect(run.output.toLowerCase()).toContain(message)
    expect(run.written).toBe(false)
    expect(existsSync(run.uploads)).toBe(false)
  })

  it('una foto que no es imagen detiene la carga con su ruta', () => {
    const run = seed(folder({ 'talento.csv': `${HEADER}\nA1;Ana;;;;;;\n`, 'fotos/A1/mala.jpg': '<?php ?>' }))
    expect(run.status).not.toBe(0)
    expect(run.output).toContain('mala.jpg')
    expect(run.written).toBe(false)
  })

  it('exige un único archivo de talento y las columnas codigo y nombre', () => {
    expect(seed(folder({ 'leeme.txt': 'x' })).output).toContain('talento.csv')
    expect(seed(folder({ 'talento.csv': HEADER, 'talento.json': '[]' })).status).not.toBe(0)
    expect(seed(folder({ 'talento.csv': 'nombre\nAna' })).output).toContain('codigo')
  })
})

describe('campos del catálogo editorial', () => {
  const photo = 'https://images.unsplash.com/photo-1'

  it('carga medidas, sí/no, fotos externas, servicios con inclusiones, eventos y portada', async () => {
    load(
      folder({
        'talento.csv':
          'Código;Nombre;Género;Talla;Calzado;Ojos;Cabello;Especialidades;Experiencia;Viaja;Destacado;Visible;Fotos URL\n' +
          `A1;Ana;Femenino;S;37;Café;Negro;Pasarela, Editorial;Cinco años;Sí;x;;${photo} ${photo}2\n` +
          'A2;Bea;;;;;;;;no;;No;\n',
        'contenido.json': JSON.stringify({
          servicios: [{ nombre: 'VIP', inclusiones: ['Uno', "D'os"], imagen: photo }],
          eventos: [{ nombre: 'Gala', imagen: photo }],
          ajustes: { nombre_agencia: 'X', hero_imagen: photo, sectores: 'Moda, Banca', seo_titulo: 'T' },
        }),
      }),
    )
    const [ana, bea] = await talent()
    expect(ana).toMatchObject({
      genero: 'Femenino', talla: 'S', calzado: '37', ojos: 'Café', cabello: 'Negro', especialidades: 'Pasarela, Editorial',
      experiencia: 'Cinco años', viaja: true, destacado: true, visible: true,
    })
    expect(ana.fotos.map((p: any) => [p.archivo, p.principal])).toEqual([[photo, true], [`${photo}2`, false]])
    expect(bea).toMatchObject({ viaja: false, destacado: false, visible: false, fotos: [] })
    const client = api.client()
    expect((await client.get('services.php')).data).toMatchObject([{ inclusiones: ['Uno', "D'os"], imagen: photo }])
    expect((await client.get('events.php')).data).toMatchObject([{ nombre: 'Gala', imagen: photo }])
    expect((await client.get('settings.php')).data).toMatchObject({ hero_imagen: photo, sectores: 'Moda, Banca', seo_titulo: 'T' })
  })

  it.each([
    ['viaja', 'codigo;nombre;viaja\nA1;Ana;quizás'],
    ['fotos_url', 'codigo;nombre;fotos_url\nA1;Ana;http://example.com/a.jpg'],
    ['fotos_url', 'codigo;nombre;fotos_url\nA1;Ana;javascript:alert(1)'],
  ])('rechaza un valor no válido en %s', (column, csv) => {
    const run = seed(folder({ 'talento.csv': csv }))
    expect(run.status).not.toBe(0)
    expect(run.output).toContain(`Fila 2: ${column}`)
  })

  it('--check valida sin escribir nada', () => {
    const input = folder({ 'talento.csv': 'codigo;nombre\nA1;Ana' })
    const out = join(dir, 'check.sql')
    const result = spawnSync(process.execPath, ['scripts/seed-from-assets.ts', input, '--check', '--out', out], { cwd: ROOT, encoding: 'utf8' })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('1 perfiles')
    expect(existsSync(out)).toBe(false)
  })
})

describe('datos de ejemplo', () => {
  it('6 perfiles con fotografía, 4 servicios y contactos que no llegan a nadie', async () => {
    load(join(ROOT, 'client-assets/ejemplo'))
    const list = await talent()
    expect(list.map((t) => t.codigo)).toEqual(['MOD-01', 'MOD-02', 'MOD-03', 'MOD-04', 'MOD-05', 'MOD-06'])
    for (const profile of list) {
      expect(profile.fotos.length).toBeGreaterThan(1)
      expect(profile.contacto.email).toMatch(/@example\.com$/)
      expect(profile.contacto.telefono).toMatch(/^[0 ]*$/)
    }
    expect(count('categories')).toBe(4)
    expect(count('services')).toBe(4)
    expect(count('faqs')).toBeGreaterThan(0)
    const settings = (await api.client().get('settings.php')).data
    expect(settings.correo).toMatch(/@example\.com$/)
    expect(settings.whatsapp).toMatch(/^[0 ]*$/)
    expect(settings.mostrar_tarifas).toBe(false)
  })
})
