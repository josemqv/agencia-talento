import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startApi, type Client, type TestApi } from './setup'

const PHP = process.env.PHP_BIN || 'php'

let api: TestApi
let admin: Client

beforeAll(async () => {
  // Límites de PHP holgados: aquí se prueba el de la aplicación (8 MB).
  api = await startApi({ ini: { upload_max_filesize: '20M', post_max_size: '64M' } })
})
beforeEach(async () => {
  api.reset()
  api.createAdmin()
  admin = (await api.login()).client
})
afterAll(() => api?.stop())

/** Imagen azul con el cuadrante superior izquierdo rojo. */
function image(format: 'jpeg' | 'png' | 'webp' | 'gif', width = 80, height = 40): Buffer {
  const code = `
    $i = imagecreatetruecolor(${width}, ${height});
    imagefilledrectangle($i, 0, 0, ${width}, ${height}, imagecolorallocate($i, 0, 0, 255));
    imagefilledrectangle($i, 0, 0, ${width / 2 - 1}, ${height / 2 - 1}, imagecolorallocate($i, 255, 0, 0));
    image${format}($i);`
  return execFileSync(PHP, ['-r', code], { maxBuffer: 64 * 1024 * 1024 })
}

/** Inserta en un JPEG un bloque EXIF con la orientación indicada. */
function oriented(jpeg: Buffer, orientation: number): Buffer {
  const tiff = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // II, 42, desplazamiento del IFD0
    0x01, 0x00, // una entrada
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // sin más IFD
  ])
  const payload = Buffer.concat([Buffer.from('Exif\0\0'), tiff])
  const header = Buffer.from([0xff, 0xe1, 0x00, payload.length + 2])
  return Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)])
}

/** Tipo, tamaño y esquinas rojas de una imagen guardada. */
function inspect(relative: string) {
  const code = `
    $f = $argv[1];
    [$w, $h] = getimagesize($f);
    $i = imagecreatefromwebp($f);
    $red = [];
    foreach (['TL' => [4, 4], 'TR' => [$w - 5, 4], 'BL' => [4, $h - 5], 'BR' => [$w - 5, $h - 5]] as $name => [$x, $y]) {
      $c = imagecolorsforindex($i, imagecolorat($i, $x, $y));
      if ($c['red'] > 180 && $c['blue'] < 90) $red[] = $name;
    }
    echo json_encode(['mime' => mime_content_type($f), 'width' => $w, 'height' => $h, 'red' => $red]);`
  return JSON.parse(execFileSync(PHP, ['-r', code, '--', join(api.uploadsDir, relative)], { encoding: 'utf8' }))
}

type File = [name: string, content: Buffer | string]

function form(fields: Record<string, string>, files: File[] = []): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.append(name, value)
  for (const [name, content] of files) data.append('files[]', new Blob([content as BlobPart]), name)
  return data
}

const send = (fields: Record<string, string>, files: File[] = [], client = admin) =>
  client.request('POST', 'upload.php', { body: form(fields, files) })

const toTalent = (id: number, ...files: File[]) => send({ target: 'talent', id: String(id) }, files)

async function talent(codigo = 'A1') {
  return (await admin.post('talent.php', { codigo, nombre: 'Ana' })).data.id as number
}

async function photos(talentId: number, count: number) {
  const files = Array.from({ length: count }, (_, i): File => [`${i}.jpg`, image('jpeg')])
  const response = await toTalent(talentId, ...files)
  expect(response.status, response.text).toBe(201)
  return response.data as any[]
}

const saved = () =>
  existsSync(api.uploadsDir)
    ? readdirSync(api.uploadsDir, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.webp'))
    : []

const exists = (relative: string) => existsSync(join(api.uploadsDir, relative))

describe('subida de fotos', () => {
  it('exige sesión (401) y token CSRF (403)', async () => {
    const id = await talent()
    const files: File[] = [['a.jpg', image('jpeg')]]
    const fields = { target: 'talent', id: String(id) }
    for (const [method, path] of [
      ['POST', 'upload.php'],
      ['PUT', 'upload.php?action=order'],
      ['PUT', 'upload.php?action=primary&id=1'],
      ['DELETE', 'upload.php?id=1'],
    ] as const) {
      const body = method === 'POST' ? form(fields, files) : undefined
      expect((await api.client().request(method, path, { body })).status, path).toBe(401)
      expect((await admin.request(method, path, { body, csrf: null })).status, path).toBe(403)
    }
    expect(saved()).toEqual([])
  })

  it('guarda WebP con nombre aleatorio en la carpeta del código; la primera es la principal', async () => {
    const id = await talent('Mo-1')
    const first = await photos(id, 2)
    expect(first.map((p) => [p.talent_id, p.principal, p.orden])).toEqual([
      [id, true, 1],
      [id, false, 2],
    ])
    for (const photo of first) {
      expect(photo.archivo).toMatch(/^talent\/Mo-1\/[0-9a-f]{32}\.webp$/)
      expect(inspect(photo.archivo).mime).toBe('image/webp')
    }
    const all = await photos(id, 1)
    expect(all).toHaveLength(3)
    expect(all.filter((p) => p.principal).map((p) => p.id)).toEqual([first[0].id])
    expect((await admin.get('talent.php?admin=1')).data[0].fotos).toEqual(all)
  })

  it('crea uploads/.htaccess al primer guardado, sin permitir ejecutar PHP', async () => {
    expect(exists('.htaccess')).toBe(false)
    await photos(await talent(), 1)
    const rules = readFileSync(join(api.uploadsDir, '.htaccess'), 'utf8')
    expect(rules).toContain('php_flag engine off')
    expect(rules).toContain('Require all denied')
  })

  it('reduce el lado mayor a 1600 px y no amplía', async () => {
    const id = await talent()
    const { data } = await toTalent(id, ['grande.png', image('png', 2000, 1000)], ['chica.webp', image('webp')])
    expect(inspect(data[0].archivo)).toMatchObject({ width: 1600, height: 800 })
    expect(inspect(data[1].archivo)).toMatchObject({ width: 80, height: 40 })
  })

  it.each([
    [1, 80, 40, 'TL'],
    [2, 80, 40, 'TR'],
    [3, 80, 40, 'BR'],
    [4, 80, 40, 'BL'],
    [5, 40, 80, 'TL'],
    [6, 40, 80, 'TR'],
    [7, 40, 80, 'BR'],
    [8, 40, 80, 'BL'],
  ])('aplica la orientación EXIF %i', async (orientation, width, height, corner) => {
    const { data } = await toTalent(await talent(), ['foto.jpg', oriented(image('jpeg'), orientation)])
    expect(inspect(data[0].archivo)).toMatchObject({ width, height, red: [corner] })
  })

  it.each([
    ['PHP renombrado', Buffer.from('<?php system($_GET["c"]); ?>')],
    ['GIF', 'gif'],
    ['JPEG cortado', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['vacío', Buffer.alloc(0)],
  ])('rechaza %s con 415 y no guarda ninguno del envío', async (_name, content) => {
    const id = await talent()
    const bad = content === 'gif' ? image('gif') : (content as Buffer)
    const response = await toTalent(id, ['buena.jpg', image('jpeg')], ['mala.jpg', bad])
    expect(response.status, response.text).toBe(415)
    expect(response.data.error).toContain('mala.jpg')
    expect(saved()).toEqual([])
    expect(api.sql('SELECT COUNT(*) FROM photos')[0]![0]).toBe('0')
  })

  it('un archivo de 9 MB da 413', async () => {
    const big = Buffer.concat([image('jpeg'), Buffer.alloc(9 * 1024 * 1024)])
    const response = await toTalent(await talent(), ['a.jpg', big])
    expect(response.status, response.text).toBe(413)
    expect(saved()).toEqual([])
  })

  it('una imagen de dimensiones desmesuradas da 413 sin decodificarla', async () => {
    const png = image('png')
    png.writeUInt32BE(30000, 16) // ancho y alto de la cabecera IHDR
    png.writeUInt32BE(30000, 20)
    expect((await toTalent(await talent(), ['bomba.png', png])).status).toBe(413)
  })

  it('MAX_FILE_SIZE superado (UPLOAD_ERR_FORM_SIZE) da 413', async () => {
    const id = await talent()
    const response = await send({ MAX_FILE_SIZE: '10', target: 'talent', id: String(id) }, [['a.jpg', image('jpeg')]])
    expect(response.status, response.text).toBe(413)
  })

  it('más de 20 archivos da 422 en vez de descartar los sobrantes', async () => {
    const small = image('jpeg')
    const files = Array.from({ length: 21 }, (_, i): File => [`${i}.jpg`, small])
    const response = await toTalent(await talent(), ...files)
    expect(response.status, response.text).toBe(422)
    expect(saved()).toEqual([])
  })

  it.each([
    [404, { target: 'talent', id: '999999' }, 1],
    [404, { target: 'service', id: '999999' }, 1],
    [404, { target: 'talent' }, 1],
    [404, { target: 'talent', id: '../1' }, 1],
    [422, { target: 'otro', id: '1' }, 1],
    [422, {}, 1],
    [422, { target: 'logo' }, 0],
    [422, { target: 'logo' }, 2],
  ] as const)('responde %i a %j con %i archivos', async (status, fields, count) => {
    const files = Array.from({ length: count }, (): File => ['a.jpg', image('jpeg')])
    const response = await send({ ...fields }, files)
    expect(response.status, response.text).toBe(status)
    expect(saved()).toEqual([])
  })

  it('nunca escribe fuera de uploads/ aunque la base tenga un código manipulado', async () => {
    const id = await talent()
    api.sql(`UPDATE talent SET codigo = '../../fuera' WHERE id = ${id}`)
    expect((await toTalent(id, ['a.jpg', image('jpeg')])).status).toBe(422)
    expect(existsSync(join(api.uploadsDir, '..', 'fuera'))).toBe(false)
    expect(saved()).toEqual([])
  })

  it('un método o acción desconocidos responden 405 o 404', async () => {
    expect((await admin.get('upload.php')).status).toBe(405)
    expect((await admin.request('PUT', 'upload.php?action=otra')).status).toBe(404)
  })
})

describe('imagen de servicio y logo', () => {
  it('sustituye la imagen del servicio y borra la anterior', async () => {
    const { id } = (await admin.post('services.php', { nombre: 'VIP', tarifa: '$1' })).data
    const upload = () => send({ target: 'service', id: String(id) }, [['a.jpg', image('jpeg')]])

    const first = await upload()
    expect(first.status, first.text).toBe(201)
    expect(first.data).toMatchObject({ id, nombre: 'VIP', tarifa: '$1' })
    expect(first.data.imagen).toMatch(/^services\/[0-9a-f]{32}\.webp$/)
    const second = await upload()
    expect(second.data.imagen).not.toBe(first.data.imagen)
    expect([exists(first.data.imagen), exists(second.data.imagen)]).toEqual([false, true])
  })

  it('sustituye el logo, devuelve Settings y borra el anterior', async () => {
    const upload = () => send({ target: 'logo' }, [['a.png', image('png')]])
    const first = await upload()
    expect(first.status, first.text).toBe(201)
    expect(first.data).toHaveProperty('faqs')
    expect(first.data.logo).toMatch(/^logo\/[0-9a-f]{32}\.webp$/)
    const second = await upload()
    expect([exists(first.data.logo), exists(second.data.logo)]).toEqual([false, true])
    expect((await api.client().get('settings.php')).data.logo).toBe(second.data.logo)
  })
})

describe('orden, principal y borrado', () => {
  it('reordena las fotos de un talento e ignora ids ajenos', async () => {
    const id = await talent()
    const other = await talent('B2')
    const [a, b, c] = await photos(id, 3)
    const [foreign] = await photos(other, 1)

    const response = await admin.put('upload.php?action=order', { talent_id: id, ids: [c.id, foreign.id, a.id, b.id] })
    expect(response.status, response.text).toBe(200)
    expect(response.data.map((p: any) => p.id)).toEqual([c.id, a.id, b.id])
    expect((await admin.get('talent.php?admin=1')).data[1].fotos).toEqual([foreign])

    expect((await admin.put('upload.php?action=order', { talent_id: 999999, ids: [] })).status).toBe(404)
    expect((await admin.put('upload.php?action=order', { talent_id: id, ids: ['1'] })).status).toBe(422)
  })

  it('primary deja una sola principal', async () => {
    const id = await talent()
    const [, b] = await photos(id, 3)
    const response = await admin.put(`upload.php?action=primary&id=${b.id}`)
    expect(response.data.map((p: any) => p.principal)).toEqual([false, true, false])
    expect((await admin.put('upload.php?action=primary&id=999999')).status).toBe(404)
  })

  it('borra la foto y su archivo; si era la principal, pasa a la primera por orden', async () => {
    const id = await talent()
    const [a, b, c] = await photos(id, 3)
    await admin.put('upload.php?action=order', { talent_id: id, ids: [a.id, c.id, b.id] })

    const response = await admin.delete(`upload.php?id=${a.id}`)
    expect(response.data.map((p: any) => [p.id, p.principal])).toEqual([
      [c.id, true],
      [b.id, false],
    ])
    expect(exists(a.archivo)).toBe(false)
    // Borrar una que no es principal no la cambia.
    expect((await admin.delete(`upload.php?id=${b.id}`)).data.map((p: any) => [p.id, p.principal])).toEqual([[c.id, true]])
    expect((await admin.delete(`upload.php?id=${b.id}`)).status).toBe(404)
  })

  it('al borrar el talento desaparecen sus archivos', async () => {
    const id = await talent()
    const list = await photos(id, 2)
    await admin.delete(`talent.php?id=${id}`)
    expect(list.map((p) => exists(p.archivo))).toEqual([false, false])
  })
})

describe('límites de PHP', () => {
  async function limited(ini: Record<string, string>) {
    const server = await startApi({ ini })
    server.createAdmin()
    return { server, client: (await server.login()).client }
  }

  it('cuerpo mayor que post_max_size: 413 con mensaje, no un éxito vacío', async () => {
    const { server, client } = await limited({ post_max_size: '1M' })
    try {
      const response = await send({ target: 'logo' }, [['a.jpg', Buffer.alloc(2 * 1024 * 1024)]], client)
      expect(response.status, response.text).toBe(413)
      expect(response.data.error).toEqual(expect.any(String))
    } finally {
      await server.stop()
    }
  })

  it('archivo mayor que upload_max_filesize (UPLOAD_ERR_INI_SIZE): 413', async () => {
    const { server, client } = await limited({ upload_max_filesize: '1M' })
    try {
      const response = await send({ target: 'logo' }, [['a.jpg', Buffer.alloc(2 * 1024 * 1024)]], client)
      expect(response.status, response.text).toBe(413)
    } finally {
      await server.stop()
    }
  })

  it('un error fatal a mitad de la subida no deja archivos huérfanos', async () => {
    const { server, client } = await limited({
      max_execution_time: '2',
      upload_max_filesize: '10M',
      post_max_size: '48M',
    })
    try {
      const id = (await client.post('talent.php', { codigo: 'A1', nombre: 'Ana' })).data.id
      // Suficientes fotos grandes para agotar el tiempo con algunas ya guardadas.
      const big = image('jpeg', 4000, 3000)
      const files = Array.from({ length: 20 }, (_, i): File => [`${i}.jpg`, big])
      const response = await send({ target: 'talent', id: String(id) }, files, client)
      expect(response.status, response.text).toBe(500)
      const left = readdirSync(server.uploadsDir, { recursive: true, encoding: 'utf8' })
      expect(left.filter((name) => name.endsWith('.webp'))).toEqual([])
      expect(server.sql('SELECT COUNT(*) FROM photos')[0]![0]).toBe('0')
    } finally {
      await server.stop()
    }
  }, 60_000)

  it('el hosting y npm run api admiten archivos de 8 MB', () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, '../..', path), 'utf8')
    for (const text of [read('public/api/.user.ini'), read('package.json')]) {
      expect(text).toMatch(/upload_max_filesize=1\dM/)
      expect(text).toMatch(/post_max_size=\d{2,}M/)
    }
  })
})
