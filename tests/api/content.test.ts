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

/** Crea un archivo dentro de uploads/ y devuelve su ruta en disco. */
function upload(relative: string): string {
  const path = join(api.uploadsDir, relative)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, 'x')
  return path
}

async function category(nombre: string, visible = true) {
  const response = await admin.post('categories.php', { nombre, visible })
  expect(response.status, response.text).toBe(201)
  return response.data
}

async function service(input: Record<string, unknown>) {
  const response = await admin.post('services.php', input)
  expect(response.status, response.text).toBe(201)
  return response.data
}

const showRates = async () => expect((await admin.put('settings.php', { mostrar_tarifas: true })).status).toBe(200)

describe.each([
  ['categories.php', { nombre: 'Edecanes' }],
  ['services.php', { nombre: 'Protocolo' }],
])('%s: acceso y operaciones comunes', (endpoint, input) => {
  it('escribir exige sesión (401) y token CSRF (403)', async () => {
    const { data } = await admin.post(endpoint, input)
    for (const [method, path, body] of [
      ['POST', endpoint, input],
      ['PUT', `${endpoint}?id=${data.id}`, { visible: false }],
      ['PUT', `${endpoint}?action=reorder`, { ids: [data.id] }],
      ['DELETE', `${endpoint}?id=${data.id}`, undefined],
    ] as const) {
      expect((await visitor().request(method, path, { json: body })).status, `${method} ${path}`).toBe(401)
      for (const csrf of [null, 'malo']) {
        expect((await admin.request(method, path, { json: body, csrf })).status, `${method} ${path}`).toBe(403)
      }
    }
  })

  it('un registro oculto solo aparece con sesión y ?admin=1', async () => {
    await admin.post(endpoint, input)
    await admin.post(endpoint, { nombre: 'Oculto', visible: false })
    for (const client of [visitor(), admin]) {
      const names = (await client.get(endpoint)).data.map((row: any) => row.nombre)
      expect(names).toEqual([input.nombre])
    }
    expect((await admin.get(`${endpoint}?admin=1`)).data).toHaveLength(2)
    expect((await visitor().get(`${endpoint}?admin=1`)).status).toBe(401)
  })

  it('responde tipos JSON, ordena por orden y reordena', async () => {
    const first = (await admin.post(endpoint, input)).data
    const second = (await admin.post(endpoint, { nombre: 'Segundo' })).data
    expect(first).toMatchObject({ id: expect.any(Number), orden: 1, visible: true })
    expect(second.orden).toBe(2)

    const response = await admin.put(`${endpoint}?action=reorder`, { ids: [second.id, first.id, 999999] })
    expect(response.data).toEqual({ ok: true })
    const ids = (await visitor().get(endpoint)).data.map((row: any) => row.id)
    expect(ids).toEqual([second.id, first.id])
  })

  it('reorder rechaza lo que no sea una lista de enteros positivos', async () => {
    for (const body of [{}, { ids: 3 }, { ids: ['1'] }, { ids: [0] }, { ids: [1.5] }, { ids: { a: 1 } }]) {
      expect((await admin.put(`${endpoint}?action=reorder`, body)).status, JSON.stringify(body)).toBe(422)
    }
  })

  it('PUT es parcial, DELETE borra, y sin id válido responde 404', async () => {
    const { data } = await admin.post(endpoint, input)
    const updated = await admin.put(`${endpoint}?id=${data.id}`, { visible: false, desconocido: 1 })
    expect(updated.status).toBe(200)
    expect(updated.data).toEqual({ ...data, visible: false })
    expect((await admin.put(`${endpoint}?id=${data.id}`, {})).data).toEqual(updated.data)

    for (const path of [endpoint, `${endpoint}?id=abc`, `${endpoint}?id=999999`, `${endpoint}?action=otra`]) {
      expect((await admin.put(path, { visible: true })).status, path).toBe(404)
    }
    expect((await admin.delete(`${endpoint}?id=${data.id}`)).data).toEqual({ ok: true })
    expect((await admin.delete(`${endpoint}?id=${data.id}`)).status).toBe(404)
  })

  it('un método no admitido responde 405 con Allow', async () => {
    const response = await admin.request('PATCH', endpoint)
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toContain('GET')
  })

  it('nombre obligatorio y visible booleano (422)', async () => {
    for (const body of [{}, { nombre: '  ' }, { nombre: 5 }, { nombre: 'x'.repeat(121) }, { nombre: 'A', visible: 'no' }]) {
      const response = await admin.post(endpoint, body)
      expect(response.status, JSON.stringify(body)).toBe(422)
      expect(response.data.error).toEqual(expect.any(String))
    }
  })
})

describe('categorías', () => {
  it('genera slugs sin tildes y no los cambia al editar', async () => {
    const created = await category('  Niñez & Modelaje Á ')
    expect(created).toMatchObject({ nombre: 'Niñez & Modelaje Á', slug: 'ninez-modelaje-a' })
    const renamed = await admin.put(`categories.php?id=${created.id}`, { nombre: 'Otra' })
    expect(renamed.data).toMatchObject({ nombre: 'Otra', slug: 'ninez-modelaje-a' })
    // El nombre nuevo cuyo slug ya está tomado recibe sufijo.
    expect((await category('Niñez & Modelaje A')).slug).toBe('ninez-modelaje-a-2')
  })

  it('el nombre es único sin distinguir mayúsculas (409) y admite 80 caracteres', async () => {
    const first = await category('Edecanes')
    const second = await category('x'.repeat(80))
    expect((await admin.post('categories.php', { nombre: 'EDECANES' })).status).toBe(409)
    expect((await admin.put(`categories.php?id=${second.id}`, { nombre: 'edecanes' })).status).toBe(409)
    expect((await admin.put(`categories.php?id=${first.id}`, { nombre: 'EDECANES' })).status).toBe(200)
    expect((await admin.post('categories.php', { nombre: 'x'.repeat(81) })).status).toBe(422)
  })

  it('no borra una categoría en uso (409)', async () => {
    const used = await category('En uso')
    api.sql(`INSERT INTO talent (codigo, slug, nombre, categoria_id) VALUES ('A1', 'a', 'A', ${used.id})`)
    const response = await admin.delete(`categories.php?id=${used.id}`)
    expect(response.status).toBe(409)
    expect((await visitor().get('categories.php')).data).toHaveLength(1)
  })
})

describe('servicios', () => {
  it('tarifa: ausente en público salvo mostrar_tarifas, siempre con ?admin=1', async () => {
    const created = await service({ nombre: 'VIP', descripcion: 'Atención', tarifa: '$100' })
    expect(created).toEqual({
      id: expect.any(Number),
      nombre: 'VIP',
      descripcion: 'Atención',
      tarifa: '$100',
      inclusiones: [],
      imagen: null,
      visible: true,
      orden: 1,
    })
    for (const client of [visitor(), admin]) {
      expect((await client.get('services.php')).data[0]).not.toHaveProperty('tarifa')
    }
    expect((await admin.get('services.php?admin=1')).data[0].tarifa).toBe('$100')
    await showRates()
    expect((await visitor().get('services.php')).data[0].tarifa).toBe('$100')
  })

  it('valida longitudes y tipos', async () => {
    for (const body of [{ descripcion: 'x'.repeat(5001) }, { tarifa: 'x'.repeat(81) }, { tarifa: 100 }, { descripcion: null }]) {
      expect((await admin.post('services.php', { nombre: 'A', ...body })).status, JSON.stringify(body)).toBe(422)
    }
  })

  it('imagen: un texto se ignora; null la quita y borra el archivo', async () => {
    const { id } = await service({ nombre: 'Con imagen' })
    const file = upload('services/foto.webp')
    api.sql(`UPDATE services SET imagen = 'services/foto.webp' WHERE id = ${id}`)

    for (const imagen of ['otra.webp', '../../config.php', '', 5]) {
      const response = await admin.put(`services.php?id=${id}`, { imagen })
      expect(response.status).toBe(200)
      expect(response.data.imagen).toBe('services/foto.webp')
    }
    expect((await admin.post('services.php', { nombre: 'Nuevo', imagen: 'x.webp' })).data.imagen).toBeNull()
    expect(existsSync(file)).toBe(true)

    expect((await admin.put(`services.php?id=${id}`, { imagen: null })).data.imagen).toBeNull()
    expect(existsSync(file)).toBe(false)
  })

  it('al borrar un servicio borra su imagen, pero nunca nada fuera de uploads/', async () => {
    const own = await service({ nombre: 'Propio' })
    const file = upload('services/propio.webp')
    api.sql(`UPDATE services SET imagen = 'services/propio.webp' WHERE id = ${own.id}`)
    expect((await admin.delete(`services.php?id=${own.id}`)).status).toBe(200)
    expect(existsSync(file)).toBe(false)

    const outside = join(api.uploadsDir, '..', 'fuera.txt')
    writeFileSync(outside, 'x')
    const bad = await service({ nombre: 'Manipulado' })
    api.sql(`UPDATE services SET imagen = '../fuera.txt' WHERE id = ${bad.id}`)
    expect((await admin.delete(`services.php?id=${bad.id}`)).status).toBe(200)
    expect(existsSync(outside)).toBe(true)
  })
})

describe('ajustes', () => {
  const settings = async (client = visitor()) => (await client.get('settings.php')).data

  it('GET público devuelve la forma de Settings, sin id', async () => {
    const response = await visitor().get('settings.php')
    expect(response.status).toBe(200)
    expect(response.data).toEqual({
      nombre_agencia: '',
      logo: null,
      whatsapp: '',
      correo: '',
      telefono: '',
      direccion: '',
      instagram: '',
      facebook: '',
      tiktok: '',
      hero_titulo: '',
      hero_texto: '',
      hero_imagen: null, sectores: '', privacidad: '', terminos: '', seo_titulo: '', seo_descripcion: '', ga4_id: '', pixel_id: '',
      sobre_texto: '',
      metricas: [],
      mostrar_tarifas: false,
      faqs: [],
    })
  })

  it('PUT exige sesión y CSRF', async () => {
    const body = { nombre_agencia: 'X' }
    expect((await visitor().put('settings.php', body)).status).toBe(401)
    expect((await admin.put('settings.php', body, { csrf: null })).status).toBe(403)
    const response = await admin.post('settings.php', body)
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('GET, PUT')
    expect((await visitor().get('settings.php?action=otra')).status).toBe(404)
  })

  it('guarda parcialmente, con métricas y preguntas en orden', async () => {
    const full = {
      nombre_agencia: 'Agencia Ñandú',
      whatsapp: '+57 (300) 000-0000',
      correo: 'hola@example.com',
      telefono: '601 000 0000',
      direccion: 'Calle 1',
      instagram: 'https://instagram.com/x',
      facebook: 'http://facebook.com/página',
      tiktok: '',
      hero_titulo: 'Título',
      hero_texto: 'Texto',
      sobre_texto: 'Sobre',
      metricas: [{ etiqueta: 'Eventos', valor: '200+' }],
      mostrar_tarifas: true,
    }
    const response = await admin.put('settings.php', {
      ...full,
      faqs: [
        { pregunta: '¿Uno?', respuesta: 'Sí' },
        { id: 99, pregunta: '¿Dos?', respuesta: 'No' },
      ],
    })
    expect(response.status, response.text).toBe(200)
    expect(response.data).toMatchObject(full)
    expect(response.data.faqs.map((f: any) => [f.pregunta, f.respuesta, f.orden])).toEqual([
      ['¿Uno?', 'Sí', 1],
      ['¿Dos?', 'No', 2],
    ])
    expect(await settings()).toEqual(response.data)

    const partial = await admin.put('settings.php', { hero_titulo: 'Nuevo' })
    expect(partial.data).toEqual({ ...response.data, hero_titulo: 'Nuevo' })

    const emptied = await admin.put('settings.php', { faqs: [], metricas: [] })
    expect(emptied.data).toMatchObject({ faqs: [], metricas: [] })
  })

  it.each([
    ['correo', 'no-es-correo'],
    ['whatsapp', '300abc'],
    ['telefono', '1'.repeat(31)],
    ['instagram', 'javascript:alert(1)'],
    ['facebook', 'facebook.com/x'],
    ['tiktok', 'https://a b'],
    ['nombre_agencia', 'x'.repeat(121)],
    ['hero_titulo', 'x'.repeat(161)],
    ['hero_texto', 'x'.repeat(5001)],
    ['direccion', 7],
    ['mostrar_tarifas', 1],
    ['metricas', { etiqueta: 'a', valor: 'b' }],
    ['metricas', Array(13).fill({ etiqueta: 'a', valor: 'b' })],
    ['metricas', [{ etiqueta: 'a', valor: '' }]],
    ['metricas', [{ etiqueta: 'x'.repeat(61), valor: '1' }]],
    ['metricas', ['a']],
    ['faqs', Array(51).fill({ pregunta: 'a', respuesta: 'b' })],
    ['faqs', [{ pregunta: 'a' }]],
    ['faqs', [{ pregunta: 'x'.repeat(256), respuesta: 'b' }]],
    ['faqs', null],
  ])('rechaza %s inválido con 422 sin guardar nada', async (field, value) => {
    await admin.put('settings.php', { faqs: [{ pregunta: 'Antes', respuesta: 'r' }] })
    const before = await settings()
    const response = await admin.put('settings.php', { sobre_texto: 'no debe guardarse', [field]: value })
    expect(response.status, response.text).toBe(422)
    expect(await settings()).toEqual(before)
  })

  it('logo: un texto se ignora; null lo quita y borra el archivo', async () => {
    const file = upload('logo/marca.webp')
    api.sql("UPDATE settings SET logo = 'logo/marca.webp'")
    for (const logo of ['otro.webp', '', 3]) {
      const response = await admin.put('settings.php', { logo })
      expect(response.status).toBe(200)
      expect(response.data.logo).toBe('logo/marca.webp')
    }
    expect(existsSync(file)).toBe(true)
    expect((await admin.put('settings.php', { logo: null })).data.logo).toBeNull()
    expect(existsSync(file)).toBe(false)
  })
})

describe('campos añadidos', () => {
  it('inclusiones: lista de textos, sustituye la anterior y se valida', async () => {
    const created = await service({ nombre: 'VIP', inclusiones: [' Uno ', 'Dos "2"'] })
    expect(created.inclusiones).toEqual(['Uno', 'Dos "2"'])
    const path = `services.php?id=${created.id}`
    expect((await admin.put(path, { nombre: 'VIP 2' })).data.inclusiones).toEqual(['Uno', 'Dos "2"'])
    expect((await admin.put(path, { inclusiones: [] })).data.inclusiones).toEqual([])
    for (const inclusiones of ['a', { a: 'b' }, [''], [5], ['x'.repeat(121)], Array(13).fill('a')]) {
      expect((await admin.put(path, { inclusiones })).status, JSON.stringify(inclusiones)).toBe(422)
    }
  })

  it('analítica: solo identificadores con su forma exacta', async () => {
    const saved = await admin.put('settings.php', { ga4_id: 'g-abc123def4', pixel_id: '123456789012345' })
    expect(saved.data).toMatchObject({ ga4_id: 'G-ABC123DEF4', pixel_id: '123456789012345' })
    expect((await admin.put('settings.php', { ga4_id: 'GTM-ABC1234', pixel_id: '' })).data).toMatchObject({ ga4_id: 'GTM-ABC1234', pixel_id: '' })
    for (const bad of [{ ga4_id: 'UA-1234-1' }, { ga4_id: "G-1234');alert(1)" }, { pixel_id: '12a45' }, { pixel_id: '1' }]) {
      expect((await admin.put('settings.php', bad)).status, JSON.stringify(bad)).toBe(422)
    }
  })
})

describe('copia de seguridad', () => {
  it('exige sesión y un formato conocido', async () => {
    expect((await visitor().get('backup.php')).status).toBe(401)
    expect((await admin.get('backup.php?formato=xml')).status).toBe(422)
    expect((await admin.post('backup.php', {})).status).toBe(405)
  })

  it('en JSON lleva los datos pero nunca los administradores', async () => {
    await category('Edecanes')
    const response = await admin.get('backup.php')
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="respaldo-.*\.json"$/)
    expect(response.data.tablas.categories).toHaveLength(1)
    expect(Object.keys(response.data.tablas)).not.toContain('admins')
    expect(response.text).not.toContain('$2y$')
  })

  it('en SQL, importarlo devuelve el contenido a como estaba', async () => {
    const name = `O'Brien \\ "ñ"; -- `.trim()
    await admin.post('talent.php', { codigo: 'A1', nombre: name, contacto: { telefono: '300' } })
    await service({ nombre: 'VIP', inclusiones: ['Uno'] })
    await admin.put('settings.php', { nombre_agencia: 'Sur', faqs: [{ pregunta: '¿?', respuesta: 'Línea 1\nLínea 2' }] })
    const read = async () => [
      (await admin.get('talent.php?admin=1')).data,
      (await admin.get('services.php?admin=1')).data,
      (await admin.get('settings.php')).data,
    ]
    const before = await read()
    const { text } = await admin.get('backup.php?formato=sql')
    await admin.post('talent.php', { codigo: 'B2', nombre: 'Otra' })
    await admin.put('settings.php', { nombre_agencia: 'Cambiada', faqs: [] })
    api.sql(text)
    expect(await read()).toEqual(before)
  })
})
