import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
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

function upload(id: number) {
  const png = execFileSync(process.env.PHP_BIN || 'php', ['-r', '$i = imagecreatetruecolor(8, 8); imagepng($i);'])
  const body = new FormData()
  body.set('target', 'event')
  body.set('id', String(id))
  body.append('files[]', new Blob([png as BlobPart]), 'foto.png')
  return admin.request('POST', 'upload.php', { body })
}

describe('eventos', () => {
  it('solo publica los visibles que tienen foto, y al borrar quita el archivo', async () => {
    const { data: event } = await admin.post('events.php', { nombre: 'Feria' })
    expect(event).toMatchObject({ nombre: 'Feria', imagen: null, visible: true })
    expect((await visitor().get('events.php')).data).toEqual([])

    const uploaded = await upload(event.id)
    expect(uploaded.status).toBe(201)
    expect(uploaded.data.visible).toBe(true)
    const file = join(api.uploadsDir, uploaded.data.imagen)
    expect(existsSync(file)).toBe(true)
    expect((await visitor().get('events.php')).data).toEqual([uploaded.data])

    await admin.put(`events.php?id=${event.id}`, { visible: false })
    expect((await visitor().get('events.php')).data).toEqual([])

    await admin.delete(`events.php?id=${event.id}`)
    expect(existsSync(file)).toBe(false)
  })

  it('sin sesión no se puede escribir ni ver la lista de administración', async () => {
    expect((await visitor().post('events.php', { nombre: 'X' })).status).toBe(401)
    expect((await visitor().get('events.php?admin=1')).status).toBe(401)
  })

  it('el nombre es obligatorio', async () => {
    expect((await admin.post('events.php', { nombre: ' ' })).status).toBe(422)
  })

  it('el perfil guarda provincia, idiomas y medidas', async () => {
    const { data } = await admin.post('talent.php', {
      codigo: 'A1', nombre: 'Ana', provincia: 'Heredia', idiomas: 'Español, Inglés', medidas: 'Talla S',
    })
    expect((await visitor().get('talent.php')).data[0]).toMatchObject({
      id: data.id, provincia: 'Heredia', idiomas: 'Español, Inglés', medidas: 'Talla S',
    })
  })
})
