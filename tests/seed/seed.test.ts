import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { decodeText, parseCsv, readXlsx } from '../../scripts/seed-from-assets'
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
  it('lee la primera hoja de un .xlsx, con filas y celdas vacías', () => {
    expect(readXlsx(xlsx())).toEqual([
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

describe('datos de ejemplo', () => {
  it('8 perfiles con siluetas, los 5 servicios y contactos que no llegan a nadie', async () => {
    load(join(ROOT, 'client-assets/ejemplo'))
    const list = await talent()
    expect(list).toHaveLength(8)
    for (const profile of list) {
      expect(profile.fotos.length).toBeGreaterThan(0)
      expect(profile.descripcion).toMatch(/ejemplo/i)
      expect(profile.contacto.email).toMatch(/@example\.com$/)
      expect(profile.contacto.telefono).toMatch(/^[0 ]*$/)
    }
    expect(api.sql('SELECT nombre FROM services ORDER BY orden').map((row) => row[0])).toEqual([
      'Edecanes AAA',
      'Protocolo VIP',
      'Activaciones BTL',
      'Modelos de Pasarela',
      'Staff de Congresos',
    ])
    expect(count('faqs')).toBeGreaterThan(0)
    const settings = (await api.client().get('settings.php')).data
    expect(settings.nombre_agencia).toMatch(/ejemplo/i)
    expect(settings.correo).toMatch(/@example\.com$/)
    expect(settings.whatsapp).toMatch(/^[0 ]*$/)
    expect(settings.mostrar_tarifas).toBe(false)
    // Las fotos de ejemplo son siluetas generadas, pequeñas.
    for (const code of readdirSync(join(ROOT, 'client-assets/ejemplo/fotos'))) {
      for (const file of readdirSync(join(ROOT, 'client-assets/ejemplo/fotos', code))) {
        expect(readFileSync(join(ROOT, 'client-assets/ejemplo/fotos', code, file)).length).toBeLessThan(60_000)
      }
    }
  })
})
