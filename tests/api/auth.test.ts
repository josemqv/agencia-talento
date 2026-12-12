import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ADMIN, SETUP_KEY, startApi, type TestApi } from './setup'

let api: TestApi

beforeAll(async () => {
  api = await startApi()
})
beforeEach(() => api.reset())
afterAll(() => api?.stop())

const LOGIN = 'auth.php?action=login'
const SETUP = 'auth.php?action=setup'
const PASSWORD = 'auth.php?action=password'
const LOGOUT = 'auth.php?action=logout'

/** Visitante que ya pidió su token CSRF. */
async function visitor(target = api) {
  const client = target.client()
  await client.get('auth.php')
  return client
}

async function tryLogin(password: string, usuario = ADMIN.usuario) {
  const client = await visitor()
  return client.post(LOGIN, { usuario, password })
}

async function authenticated(client: ReturnType<TestApi['client']>) {
  return (await client.get('auth.php')).data.authenticated as boolean
}

describe('esquema', () => {
  it('crea las tablas, una fila de ajustes y admite importarse dos veces', () => {
    const tables = api.sql('SHOW TABLES').map((row) => row[0])
    expect(tables.sort()).toEqual(
      ['admins', 'categories', 'events', 'faqs', 'login_attempts', 'photos', 'services', 'settings', 'talent', 'talent_private'],
    )
    api.sql(readFileSync('database/schema.sql', 'utf8'))
    expect(api.sql('SELECT COUNT(*), MAX(mostrar_tarifas) FROM settings')).toEqual([['1', '0']])
  })
})

describe('GET auth.php', () => {
  it('sin sesión devuelve authenticated false y un token CSRF', async () => {
    const response = await api.client().get('auth.php')
    expect(response.status).toBe(200)
    expect(response.data).toEqual({
      authenticated: false,
      needs_setup: true,
      csrf: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(response.headers.get('cache-control')).toContain('no-store')
  })

  it('needs_setup es false cuando ya hay un administrador', async () => {
    api.createAdmin()
    expect((await api.client().get('auth.php')).data.needs_setup).toBe(false)
  })

  it('la cookie es HttpOnly y SameSite=Lax, y Secure solo bajo HTTPS', async () => {
    const plain = (await api.client().get('auth.php')).headers.get('set-cookie')!
    expect(plain).toMatch(/HttpOnly/i)
    expect(plain).toMatch(/SameSite=Lax/i)
    expect(plain).not.toMatch(/; *secure/i)

    const https = await api.client().get('auth.php', { headers: { 'X-Forwarded-Proto': 'https' } })
    expect(https.headers.get('set-cookie')).toMatch(/; *secure/i)
  })
})

describe('setup', () => {
  const body = { setup_key: SETUP_KEY, ...ADMIN }

  it('crea el primer administrador, inicia sesión y guarda solo el hash', async () => {
    const client = await visitor()
    const response = await client.post(SETUP, body)
    expect(response.status).toBe(201)
    expect(response.data).toMatchObject({ authenticated: true, needs_setup: false })
    expect(await authenticated(client)).toBe(true)

    const [[usuario, hash]] = api.sql('SELECT usuario, password_hash FROM admins') as [[string, string]]
    expect(usuario).toBe(ADMIN.usuario)
    expect(hash).toMatch(/^\$2y\$/)
    expect(hash).not.toContain(ADMIN.password)
  })

  it('el segundo setup responde 403', async () => {
    await (await visitor()).post(SETUP, body)
    const response = await (await visitor()).post(SETUP, { ...body, usuario: 'otro' })
    expect(response.status).toBe(403)
    expect(response.data.error).toEqual(expect.any(String))
    expect(api.sql('SELECT COUNT(*) FROM admins')).toEqual([['1']])
  })

  it('rechaza una llave errónea o ausente con 403', async () => {
    const client = await visitor()
    expect((await client.post(SETUP, { ...body, setup_key: 'otra' })).status).toBe(403)
    expect((await client.post(SETUP, { ...ADMIN })).status).toBe(403)
    expect((await client.post(SETUP, { ...body, setup_key: ['x'] })).status).toBe(403)
    expect(api.sql('SELECT COUNT(*) FROM admins')).toEqual([['0']])
  })

  it('rechaza la llave vacía y la de config.example.php aunque coincidan', async () => {
    const example = /'setup_key'\s*=>\s*'([^']*)'/.exec(readFileSync('public/api/config.example.php', 'utf8'))?.[1]
    expect(example).toBeTruthy()

    for (const key of ['', example!]) {
      const insecure = await startApi({ config: { setup_key: key } })
      try {
        const response = await (await visitor(insecure)).post(SETUP, { ...body, setup_key: key })
        expect(response.status).toBe(403)
        expect(insecure.sql('SELECT COUNT(*) FROM admins')).toEqual([['0']])
      } finally {
        await insecure.stop()
      }
    }
  })

  it('limita los intentos de adivinar la llave', async () => {
    const client = await visitor()
    for (let i = 0; i < 5; i++) {
      expect((await client.post(SETUP, { ...body, setup_key: `mala-${i}` })).status).toBe(403)
    }
    expect((await client.post(SETUP, body)).status).toBe(429)
  })

  it('valida usuario y contraseña con 422', async () => {
    const client = await visitor()
    for (const bad of [
      { usuario: '' },
      { usuario: 'ab' },
      { password: 'corta' },
      { password: 'x'.repeat(73) },
      { password: 12345678901 },
    ]) {
      expect((await client.post(SETUP, { ...body, ...bad })).status).toBe(422)
    }
    expect(api.sql('SELECT COUNT(*) FROM admins')).toEqual([['0']])
  })

  it('exige el token CSRF', async () => {
    const client = await visitor()
    expect((await client.post(SETUP, body, { csrf: null })).status).toBe(403)
    expect((await api.client().post(SETUP, body)).status).toBe(403)
  })
})

describe('login', () => {
  beforeEach(() => api.createAdmin())

  it('responde 200, regenera la sesión y cambia el token', async () => {
    const client = await visitor()
    const before = { cookie: client.cookie, csrf: client.csrf }
    const response = await client.post(LOGIN, ADMIN)

    expect(response.status).toBe(200)
    expect(response.data).toEqual({ authenticated: true, needs_setup: false, csrf: expect.any(String) })
    const setCookie = response.headers.get('set-cookie')!
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
    expect(client.cookie).not.toBe(before.cookie)
    expect(client.csrf).not.toBe(before.csrf)
    expect(await authenticated(client)).toBe(true)

    const fixed = api.client()
    fixed.cookie = before.cookie
    expect(await authenticated(fixed)).toBe(false)
  })

  it('no acepta un identificador de sesión elegido por el cliente', async () => {
    const client = api.client()
    const chosen = 'abcdefghijklmnopqrstuvwxyz012345'
    await client.get('auth.php')
    const name = client.cookie.split('=')[0]!
    client.cookie = `${name}=${chosen}`
    await client.get('auth.php')
    expect(client.cookie).not.toContain(chosen)
  })

  it('clave errónea o usuario inexistente responden 401 con el mismo mensaje', async () => {
    const wrong = await tryLogin('incorrecta-123')
    const unknown = await tryLogin(ADMIN.password, 'nadie')
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(wrong.data).toEqual(unknown.data)
    expect(wrong.data.error).toEqual(expect.any(String))
  })

  it('sin token CSRF, o con uno ajeno, responde 403', async () => {
    const client = await visitor()
    expect((await client.post(LOGIN, ADMIN, { csrf: null })).status).toBe(403)
    expect((await client.post(LOGIN, ADMIN, { csrf: 'f'.repeat(64) })).status).toBe(403)
    expect(await authenticated(client)).toBe(false)
  })

  it('el sexto intento en 15 minutos responde 429, aun con la clave correcta', async () => {
    for (let i = 0; i < 5; i++) expect((await tryLogin('incorrecta-123')).status).toBe(401)
    const sixth = await tryLogin(ADMIN.password)
    expect(sixth.status).toBe(429)
    expect(sixth.headers.get('retry-after')).toBe('900')
    expect(sixth.data.error).toEqual(expect.any(String))
    // Los intentos rechazados no alargan el bloqueo.
    expect(api.sql('SELECT COUNT(*) FROM login_attempts')).toEqual([['5']])
  })

  it('pasados 15 minutos vuelve a permitir el acceso', async () => {
    for (let i = 0; i < 5; i++) await tryLogin('incorrecta-123')
    api.sql('UPDATE login_attempts SET attempted_at = attempted_at - INTERVAL 16 MINUTE')
    expect((await tryLogin(ADMIN.password)).status).toBe(200)
  })

  it('un acceso correcto reinicia la cuenta', async () => {
    for (let i = 0; i < 4; i++) await tryLogin('incorrecta-123')
    expect((await tryLogin(ADMIN.password)).status).toBe(200)
    for (let i = 0; i < 5; i++) expect((await tryLogin('incorrecta-123')).status).toBe(401)
  })
})

describe('cambio de contraseña y salida', () => {
  const nueva = 'otra-clave-segura-456'
  beforeEach(() => api.createAdmin())

  it('sin sesión 401 y sin CSRF 403', async () => {
    const client = await visitor()
    expect((await client.post(PASSWORD, { current: ADMIN.password, password: nueva })).status).toBe(401)
    expect((await client.post(LOGOUT)).status).toBe(401)

    const session = await api.login()
    expect((await session.client.post(PASSWORD, { current: ADMIN.password, password: nueva }, { csrf: null })).status).toBe(403)
    expect((await session.client.post(LOGOUT, undefined, { csrf: 'f'.repeat(64) })).status).toBe(403)
    expect(await authenticated(session.client)).toBe(true)
  })

  it('exige la contraseña actual (422, no 401, para no cerrar el panel)', async () => {
    const { client } = await api.login()
    expect((await client.post(PASSWORD, { password: nueva })).status).toBe(422)
    expect((await client.post(PASSWORD, { current: 'incorrecta-123', password: nueva })).status).toBe(422)
    expect((await client.post(PASSWORD, { current: ADMIN.password, password: 'corta' })).status).toBe(422)
    expect((await tryLogin(ADMIN.password)).status).toBe(200)
  })

  it('cambia la clave y cierra las demás sesiones', async () => {
    const { client } = await api.login()
    const other = await api.login()
    const response = await client.post(PASSWORD, { current: ADMIN.password, password: nueva })

    expect(response.status).toBe(200)
    expect(response.data.authenticated).toBe(true)
    expect(await authenticated(client)).toBe(true)
    expect(await authenticated(other.client)).toBe(false)
    expect((await tryLogin(ADMIN.password)).status).toBe(401)
    expect((await tryLogin(nueva)).status).toBe(200)
  })

  it('logout cierra la sesión en el servidor', async () => {
    const { client, cookie } = await api.login()
    const response = await client.post(LOGOUT)
    expect(response.status).toBe(200)
    expect(response.data).toEqual({ authenticated: false, needs_setup: false, csrf: expect.any(String) })
    expect(await authenticated(client)).toBe(false)

    const old = api.client()
    old.cookie = cookie
    expect(await authenticated(old)).toBe(false)
  })

  it('una sesión de un administrador borrado deja de valer', async () => {
    const { client } = await api.login()
    api.sql('DELETE FROM admins')
    expect(await authenticated(client)).toBe(false)
  })
})

describe('sesiones', () => {
  beforeEach(() => api.createAdmin())

  const sessionFile = (cookie: string) => join(api.sessionsDir, `sess_${cookie.split('=')[1]}`)

  it('se guardan en la carpeta privada configurada', async () => {
    const { cookie } = await api.login()
    expect(existsSync(sessionFile(cookie))).toBe(true)
  })

  it('caducan a las 8 horas del acceso, aunque haya actividad', async () => {
    const { client, cookie } = await api.login()
    const age = (seconds: number) => {
      const file = sessionFile(cookie)
      const since = Math.floor(Date.now() / 1000) - seconds
      const data = readFileSync(file, 'utf8')
      expect(data).toMatch(/since\|i:\d+;/)
      writeFileSync(file, data.replace(/since\|i:\d+;/, `since|i:${since};`))
    }

    age(8 * 3600 - 60)
    expect(await authenticated(client)).toBe(true)
    age(8 * 3600 + 60)
    expect(await authenticated(client)).toBe(false)
    expect((await client.post(LOGOUT)).status).toBe(401)
  })

  it('no crea la carpeta dentro de la raíz web y sigue funcionando', async () => {
    const inside = resolve('public/api/sesiones-de-prueba')
    const exposed = await startApi({ config: { session_dir: inside } })
    try {
      exposed.createAdmin()
      const { client } = await exposed.login()
      expect(await authenticated(client)).toBe(true)
      expect(existsSync(inside)).toBe(false)
      expect(readdirSync(exposed.sessionsDir.replace(/sessions$/, '')).some((f) => f.startsWith('sess_'))).toBe(true)
    } finally {
      await exposed.stop()
    }
  })
})

describe('configuración de PHP', () => {
  it('api/.user.ini impide que un aviso de arranque preceda al JSON', () => {
    const ini = readFileSync('public/api/.user.ini', 'utf8')
    expect(ini).toMatch(/^display_startup_errors\s*=\s*0$/m)
    expect(ini).toMatch(/^display_errors\s*=\s*0$/m)
  })
})

describe('errores', () => {
  it('acción desconocida 404, método no admitido 405 y JSON inválido 400', async () => {
    const client = await visitor()
    expect((await client.post('auth.php?action=nada', {})).status).toBe(404)
    expect((await client.delete('auth.php')).status).toBe(405)
    expect((await client.get(LOGIN)).status).toBe(405)
    for (const body of ['{no es json', '"texto"', '[1,2]', '[]', '5', 'null']) {
      api.sql('DELETE FROM login_attempts') // Cada petición cuenta como intento de acceso.
      const response = await client.request('POST', LOGIN, { body, headers: { 'Content-Type': 'application/json' } })
      expect(response.status).toBe(400)
      expect(response.data.error).toEqual(expect.any(String))
    }
  })

  it('un fallo de base de datos responde 500 sin detalles', async () => {
    const broken = await startApi({ config: { db_name: 'no_existe_secreta_test' } })
    try {
      const response = await broken.client().get('auth.php')
      expect(response.status).toBe(500)
      expect(response.data).toEqual({ error: 'Error interno del servidor.' })
      expect(response.text).not.toMatch(/SQLSTATE|no_existe|PDO|\.php/i)
    } finally {
      await broken.stop()
    }
  })
})
