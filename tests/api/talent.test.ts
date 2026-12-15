import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startApi, type Client, type TestApi } from './setup'

let api: TestApi
let admin: Client

beforeAll(async () => {
  api = await startApi()
})
beforeEach(async () => {
  api.reset()
  api.createAdmin()
  admin = (await api.login()).client
})
afterAll(() => api?.stop())

const visitor = () => api.client()

const WINDOWS_MARIADB = 'C:/Program Files/MariaDB 11.8/bin/mariadb.exe'
const MARIADB = process.env.MARIADB_BIN || (existsSync(WINDOWS_MARIADB) ? WINDOWS_MARIADB : 'mariadb')
const MARIADB_ARGS = [
  '--protocol=tcp',
  `--host=${process.env.TEST_DB_HOST || '127.0.0.1'}`,
  `--port=${process.env.TEST_DB_PORT || 3307}`,
  `--user=${process.env.TEST_DB_USER || 'root'}`,
  `--password=${process.env.TEST_DB_PASS || ''}`,
  process.env.TEST_DB_NAME || 'talento_test',
]

async function create(input: Record<string, unknown>) {
  const response = await admin.post('talent.php', input)
  expect(response.status, response.text).toBe(201)
  return response.data
}

async function category(nombre: string, visible = true) {
  return (await admin.post('categories.php', { nombre, visible })).data
}

function upload(relative: string): string {
  const path = join(api.uploadsDir, relative)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, 'x')
  return path
}

function addPhoto(talentId: number, archivo: string, orden: number, principal = false) {
  api.sql(
    `INSERT INTO photos (talent_id, archivo, orden, principal) VALUES (${talentId}, '${archivo}', ${orden}, ${principal ? 1 : 0})`,
  )
}

const contacto = { telefono: '+57 300 000 0000', email: 'ana@example.com' }

describe('lectura', () => {
  it('guarda medidas, especialidades, viaja y destacado, y los valida', async () => {
    const fields = {
      genero: 'Femenino', talla: 'S', calzado: '37', ojos: 'Café', cabello: 'Negro', especialidades: 'Pasarela, Editorial',
      experiencia: 'Cinco años', viaja: true, destacado: true,
    }
    const created = await create({ codigo: 'T-1', nombre: 'Ana', ...fields })
    expect(created).toMatchObject(fields)
    const path = `talent.php?id=${created.id}`
    expect((await admin.put(path, { destacado: false })).data).toMatchObject({ ...fields, destacado: false })
    for (const bad of [{ talla: 'x'.repeat(21) }, { especialidades: 'x'.repeat(256) }, { viaja: 'sí' }, { destacado: 1 }]) {
      expect((await admin.put(path, bad)).status, JSON.stringify(bad)).toBe(422)
    }
  })

  it('crea con la forma de Talent y los valores por defecto', async () => {
    const created = await create({ codigo: 'T-1', nombre: '  Ana Mora ' })
    expect(created).toEqual({
      id: expect.any(Number),
      codigo: 'T-1',
      slug: 'ana-mora',
      nombre: 'Ana Mora',
      categoria_id: null,
      ciudad: '',
      estatura: null,
      provincia: '',
      idiomas: '',
      medidas: '', genero: '', talla: '', calzado: '', ojos: '', cabello: '', especialidades: '', experiencia: '', viaja: false, destacado: false,
      descripcion: '',
      tarifa: '',
      visible: true,
      orden: 1,
      fotos: [],
      contacto: { telefono: '', email: '' },
    })
  })

  it('la respuesta pública no contiene contacto, telefono ni email, ni con sesión', async () => {
    await create({ codigo: 'A', nombre: 'Ana', contacto })
    await admin.put('settings.php', { mostrar_tarifas: true })
    for (const client of [visitor(), admin]) {
      for (const path of ['talent.php', 'talent.php?slug=ana']) {
        const { text } = await client.get(path)
        expect(text).not.toMatch(/"(contacto|telefono|email)"|example\.com|300 000/)
      }
    }
    expect((await admin.get('talent.php?admin=1')).data[0].contacto).toEqual(contacto)
    expect((await admin.get('talent.php?admin=1&slug=ana')).data.contacto).toEqual(contacto)
    expect((await visitor().get('talent.php?admin=1')).status).toBe(401)
  })

  it('tarifa: ausente en público salvo mostrar_tarifas, siempre con ?admin=1', async () => {
    await create({ codigo: 'A', nombre: 'Ana', tarifa: '$5' })
    expect((await visitor().get('talent.php')).data[0]).not.toHaveProperty('tarifa')
    expect((await visitor().get('talent.php?slug=ana')).data).not.toHaveProperty('tarifa')
    expect((await admin.get('talent.php?admin=1')).data[0].tarifa).toBe('$5')
    await admin.put('settings.php', { mostrar_tarifas: true })
    expect((await visitor().get('talent.php?slug=ana')).data.tarifa).toBe('$5')
  })

  it('los ocultos no aparecen; ?slug= de un oculto o inexistente da 404', async () => {
    await create({ codigo: 'A', nombre: 'Ana' })
    await create({ codigo: 'B', nombre: 'Bea', visible: false })
    expect((await visitor().get('talent.php')).data.map((t: any) => t.nombre)).toEqual(['Ana'])
    expect((await admin.get('talent.php')).data).toHaveLength(1)
    expect((await admin.get('talent.php?admin=1')).data).toHaveLength(2)
    for (const path of ['talent.php?slug=bea', 'talent.php?slug=nadie', 'talent.php?slug=', 'talent.php?slug[]=ana']) {
      expect((await visitor().get(path)).status, path).toBe(404)
    }
    expect((await admin.get('talent.php?admin=1&slug=bea')).data.nombre).toBe('Bea')
  })

  it('?categoria= filtra; desconocida u oculta devuelve []', async () => {
    const shown = await category('Edecanes')
    const hidden = await category('Secreta', false)
    await create({ codigo: 'A', nombre: 'Ana', categoria_id: shown.id })
    await create({ codigo: 'B', nombre: 'Bea', categoria_id: hidden.id })

    expect((await visitor().get('talent.php?categoria=edecanes')).data.map((t: any) => t.codigo)).toEqual(['A'])
    for (const slug of ['secreta', 'nada', '', "' OR 1=1 -- "]) {
      const response = await visitor().get(`talent.php?categoria=${encodeURIComponent(slug)}`)
      expect([response.status, response.data], slug).toEqual([200, []])
    }
    expect((await admin.get('talent.php?admin=1&categoria=edecanes')).data).toHaveLength(1)
    // Ocultar la categoría no oculta a su talento.
    expect((await visitor().get('talent.php')).data.map((t: any) => t.categoria_id)).toEqual([shown.id, hidden.id])
  })

  it('devuelve las fotos de cada perfil ordenadas por orden', async () => {
    const ana = await create({ codigo: 'A', nombre: 'Ana' })
    const bea = await create({ codigo: 'B', nombre: 'Bea' })
    addPhoto(ana.id, 'talent/A/2.webp', 2)
    addPhoto(ana.id, 'talent/A/1.webp', 1, true)
    addPhoto(bea.id, 'talent/B/1.webp', 1, true)

    const list = (await visitor().get('talent.php')).data
    expect(list[0].fotos).toEqual([
      { id: expect.any(Number), talent_id: ana.id, archivo: 'talent/A/1.webp', principal: true, orden: 1 },
      { id: expect.any(Number), talent_id: ana.id, archivo: 'talent/A/2.webp', principal: false, orden: 2 },
    ])
    expect(list[1].fotos).toHaveLength(1)
  })
})

describe('alta y edición', () => {
  it('dos "Ana Mora" reciben ana-mora y ana-mora-2, y el slug no cambia al editar', async () => {
    const first = await create({ codigo: 'A', nombre: 'Ana Mora' })
    const second = await create({ codigo: 'B', nombre: 'Ana Mora' })
    const third = await create({ codigo: 'C', nombre: 'ana mora' })
    expect([first.slug, second.slug, third.slug]).toEqual(['ana-mora', 'ana-mora-2', 'ana-mora-3'])
    const renamed = await admin.put(`talent.php?id=${first.id}`, { nombre: 'Otra Persona' })
    expect(renamed.data).toMatchObject({ nombre: 'Otra Persona', slug: 'ana-mora' })
    expect((await create({ codigo: 'D', nombre: '李' })).slug).toBe('perfil')
  })

  it('si otra escritura toma el slug a la vez, repite la transacción y usa el siguiente', async () => {
    // Otra conexión inserta "ana-mora" y tarda en confirmar: el alta no la ve al
    // elegir slug y choca al insertar.
    const other = spawn(MARIADB, [...MARIADB_ARGS, '--unbuffered', '--skip-column-names', '--batch'])
    const done = new Promise((resolve) => other.once('exit', resolve))
    const inserted = new Promise((resolve) => other.stdout.once('data', resolve))
    other.stdin.end(
      "BEGIN; INSERT INTO talent (codigo, slug, nombre) VALUES ('X', 'ana-mora', 'Ana Mora');" +
        "SELECT 'listo'; DO SLEEP(2); COMMIT;",
    )
    await inserted
    const response = await admin.post('talent.php', { codigo: 'A', nombre: 'Ana Mora' })
    await done
    expect(response.status, response.text).toBe(201)
    expect(response.data.slug).toBe('ana-mora-2')
  })

  it('reconoce la clave repetida con el formato de MariaDB y el de MySQL 8', () => {
    const code = `
      require 'public/api/lib/content.php';
      foreach (['uq_t_slug', 'talent.uq_t_slug', 'talent.otra', 'x_uq_t_slug'] as $key) {
        $e = new PDOException("Duplicate entry 'a.uq_t_slug' for key '$key'");
        $e->errorInfo = ['23000', 1062, ''];
        echo (int) is_duplicate($e, 'uq_t_slug');
      }`
    expect(execFileSync(process.env.PHP_BIN || 'php', ['-r', code], { encoding: 'utf8' })).toBe('1100')
  })

  it('codigo repetido da 409, sin distinguir mayúsculas, y no crea nada', async () => {
    await create({ codigo: 'ab1', nombre: 'Ana' })
    const response = await admin.post('talent.php', { codigo: 'AB1', nombre: 'Bea', contacto })
    expect(response.status).toBe(409)
    expect(api.sql('SELECT COUNT(*) FROM talent')[0]![0]).toBe('1')
  })

  it.each([
    '', '..', '.', '../x', 'a/b', 'a\\b', 'a b', 'a.b', 'abc\n', 'abc\0', ' abc', 'ñ', 'x'.repeat(41), 12, null,
  ])('rechaza el codigo %j (422)', async (codigo) => {
    expect((await admin.post('talent.php', { codigo, nombre: 'Ana' })).status).toBe(422)
  })

  it('admite el codigo de 40 caracteres con guiones', async () => {
    expect((await create({ codigo: 'a_B-9'.repeat(8), nombre: 'Ana' })).codigo).toHaveLength(40)
  })

  it('codigo es inmutable: omitido o igual se admite, distinto da 422 sin cambiar nada', async () => {
    const { id } = await create({ codigo: 'Ana1', nombre: 'Ana' })
    expect((await admin.put(`talent.php?id=${id}`, { codigo: 'Ana1', ciudad: 'Cali' })).status).toBe(200)
    for (const codigo of ['ana1', 'Ana2', '../Ana1', '', 1]) {
      expect((await admin.put(`talent.php?id=${id}`, { codigo, ciudad: 'Otra' })).status, String(codigo)).toBe(422)
    }
    expect((await admin.get('talent.php?admin=1')).data[0]).toMatchObject({ codigo: 'Ana1', ciudad: 'Cali' })
  })

  it('PUT es parcial', async () => {
    const created = await create({
      codigo: 'A',
      nombre: 'Ana',
      ciudad: 'Cali',
      estatura: 172,
      descripcion: 'Hola',
      tarifa: '$5',
      contacto,
    })
    const response = await admin.put(`talent.php?id=${created.id}`, { visible: false, desconocido: 'x' })
    expect(response.data).toEqual({ ...created, visible: false })
    expect((await admin.put(`talent.php?id=${created.id}`, { estatura: null })).data.estatura).toBeNull()
  })

  it('contacto se combina: lo omitido se conserva y "" lo borra', async () => {
    const { id } = await create({ codigo: 'A', nombre: 'Ana', contacto })
    const put = async (body: unknown) => (await admin.put(`talent.php?id=${id}`, body)).data.contacto

    expect(await put({ contacto: { email: '' } })).toEqual({ telefono: contacto.telefono, email: '' })
    expect(await put({ contacto: { email: 'b@example.com' } })).toEqual({ ...contacto, email: 'b@example.com' })
    expect(await put({ contacto: { telefono: '' } })).toEqual({ telefono: '', email: 'b@example.com' })
    expect(await put({ contacto: {} })).toEqual({ telefono: '', email: 'b@example.com' })
    expect(await put({ ciudad: 'Cali' })).toEqual({ telefono: '', email: 'b@example.com' })
  })

  it('contacto sin fila previa se crea al editar', async () => {
    const { id } = await create({ codigo: 'A', nombre: 'Ana' })
    const response = await admin.put(`talent.php?id=${id}`, { contacto: { telefono: '123' } })
    expect(response.data.contacto).toEqual({ telefono: '123', email: '' })
  })

  it('categoria_id debe existir o ser null', async () => {
    const { id: categoryId } = await category('Edecanes')
    const { id } = await create({ codigo: 'A', nombre: 'Ana', categoria_id: categoryId })
    for (const categoria_id of [999999, 0, -1, '1', 1.5]) {
      expect((await admin.put(`talent.php?id=${id}`, { categoria_id })).status, String(categoria_id)).toBe(422)
    }
    expect((await admin.put(`talent.php?id=${id}`, { categoria_id: null })).data.categoria_id).toBeNull()
  })

  it.each([
    { nombre: '' },
    { nombre: 'x'.repeat(121) },
    { ciudad: 'x'.repeat(81) },
    { estatura: 49 },
    { estatura: 251 },
    { estatura: 170.5 },
    { estatura: '170' },
    { descripcion: 'x'.repeat(5001) },
    { tarifa: 'x'.repeat(81) },
    { visible: 1 },
    { contacto: 'ana@example.com' },
    { contacto: ['1'] },
    { contacto: { telefono: 'x'.repeat(41) } },
    { contacto: { email: 'malo' } },
    { contacto: { email: null } },
  ])('rechaza %j con 422 en POST y PUT', async (invalid) => {
    const { id } = await create({ codigo: 'A', nombre: 'Ana' })
    expect((await admin.post('talent.php', { codigo: 'B', nombre: 'Bea', ...invalid })).status).toBe(422)
    expect((await admin.put(`talent.php?id=${id}`, invalid)).status).toBe(422)
    expect(api.sql('SELECT COUNT(*) FROM talent')[0]![0]).toBe('1')
  })

  it('exige sesión y CSRF, y 404 o 405 donde toca', async () => {
    const { id } = await create({ codigo: 'A', nombre: 'Ana' })
    for (const [method, path] of [
      ['POST', 'talent.php'],
      ['PUT', `talent.php?id=${id}`],
      ['PUT', 'talent.php?action=reorder'],
      ['DELETE', `talent.php?id=${id}`],
    ] as const) {
      expect((await visitor().request(method, path, { json: {} })).status, path).toBe(401)
      expect((await admin.request(method, path, { json: {}, csrf: 'malo' })).status, path).toBe(403)
    }
    expect((await admin.put('talent.php?id=999999', { nombre: 'x' })).status).toBe(404)
    expect((await admin.delete('talent.php?id=999999')).status).toBe(404)
    expect((await admin.request('PATCH', 'talent.php')).status).toBe(405)
  })

  it('reordena', async () => {
    const a = await create({ codigo: 'A', nombre: 'Ana' })
    const b = await create({ codigo: 'B', nombre: 'Bea' })
    expect((await admin.put('talent.php?action=reorder', { ids: [b.id, a.id] })).data).toEqual({ ok: true })
    expect((await visitor().get('talent.php')).data.map((t: any) => t.id)).toEqual([b.id, a.id])
  })
})

describe('borrado', () => {
  it('borra filas y los archivos de photos.archivo, y solo esos', async () => {
    const ana = await create({ codigo: 'A', nombre: 'Ana', contacto })
    const bea = await create({ codigo: 'B', nombre: 'Bea' })
    const own = upload('talent/A/1.webp')
    const elsewhere = upload('talent/otra/2.webp')
    const unlisted = upload('talent/A/suelto.webp')
    const other = upload('talent/B/1.webp')
    addPhoto(ana.id, 'talent/A/1.webp', 1, true)
    addPhoto(ana.id, 'talent/otra/2.webp', 2)
    addPhoto(ana.id, 'talent/A/no-existe.webp', 3)
    addPhoto(bea.id, 'talent/B/1.webp', 1, true)

    expect((await admin.delete(`talent.php?id=${ana.id}`)).data).toEqual({ ok: true })
    expect([own, elsewhere, unlisted, other].map((path) => existsSync(path))).toEqual([false, false, true, true])
    expect(api.sql('SELECT COUNT(*) FROM photos')[0]![0]).toBe('1')
    expect(api.sql('SELECT COUNT(*) FROM talent_private')[0]![0]).toBe('0')
  })

  it('nunca borra fuera de uploads/', async () => {
    const { id } = await create({ codigo: 'A', nombre: 'Ana' })
    const outside = join(api.uploadsDir, '..', 'fuera.txt')
    writeFileSync(outside, 'x')
    addPhoto(id, '../fuera.txt', 1)
    addPhoto(id, 'talent/../../fuera.txt', 2)
    addPhoto(id, outside.replaceAll('\\', '/'), 3)
    expect((await admin.delete(`talent.php?id=${id}`)).status).toBe(200)
    expect(existsSync(outside)).toBe(true)
  })
})
