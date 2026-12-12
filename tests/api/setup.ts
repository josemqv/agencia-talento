/**
 * Arnés de las pruebas de la API.
 *
 * Uso:
 *   let api: TestApi
 *   beforeAll(async () => { api = await startApi() })
 *   beforeEach(() => api.reset())
 *   afterAll(() => api.stop())
 *
 *   api.createAdmin()
 *   const { client } = await api.login()      // envía cookie y X-CSRF-Token solo
 *   await client.post('categories.php', { nombre: 'Edecanes' })
 *   await api.client().get('categories.php')  // visitante sin sesión
 *
 * Usa siempre una base *_test (nunca la de desarrollo), un config.php temporal y
 * una carpeta uploads temporal. Todos los servidores comparten esa base: llamar a
 * startApi() otra vez la vacía. Variables: PHP_BIN, MARIADB_BIN, TEST_DB_HOST,
 * TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER, TEST_DB_PASS.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const SCHEMA = join(ROOT, 'database/schema.sql')

export const ADMIN = { usuario: 'admin', password: 'clave-de-pruebas-123' }
export const SETUP_KEY = 'llave-de-instalacion-para-pruebas'

const PHP = process.env.PHP_BIN || 'php'
const WINDOWS_MARIADB = 'C:/Program Files/MariaDB 11.8/bin/mariadb.exe'
const MARIADB = process.env.MARIADB_BIN || (existsSync(WINDOWS_MARIADB) ? WINDOWS_MARIADB : 'mariadb')

const DB = {
  host: process.env.TEST_DB_HOST || '127.0.0.1',
  port: Number(process.env.TEST_DB_PORT || 3307),
  name: process.env.TEST_DB_NAME || 'talento_test',
  user: process.env.TEST_DB_USER || 'root',
  pass: process.env.TEST_DB_PASS || '',
}

/** Ejecuta SQL con el cliente de MariaDB y devuelve las filas (celdas como texto; NULL es "NULL"). */
function mariadb(sql: string, database: string | null = DB.name): string[][] {
  const args = [
    '--protocol=tcp',
    `--host=${DB.host}`,
    `--port=${DB.port}`,
    `--user=${DB.user}`,
    '--default-character-set=utf8mb4',
    '--batch',
    '--skip-column-names',
  ]
  if (database) args.push(database)
  const output = execFileSync(MARIADB, args, {
    input: sql,
    encoding: 'utf8',
    env: { ...process.env, MYSQL_PWD: DB.pass },
    // El cliente avisa por stderr sobre SSL sin contraseña; se muestra solo si falla.
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  return output
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => line.split('\t'))
}

/** Literal SQL entre comillas. */
export function sqlString(value: string): string {
  return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
}

/** Literal PHP entre comillas simples. */
function phpString(value: string): string {
  return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
}

export interface ApiResponse<T = any> {
  status: number
  data: T
  text: string
  headers: Headers
}

export interface RequestOptions {
  /** Cuerpo JSON. */
  json?: unknown
  /** Cuerpo en bruto (texto o FormData para subidas). */
  body?: BodyInit
  /** Cabeceras adicionales; sustituyen a las automáticas. */
  headers?: Record<string, string>
  /** null omite X-CSRF-Token; una cadena envía ese valor. Por defecto, el token conocido. */
  csrf?: string | null
}

/** Cliente HTTP con cookie de sesión y token CSRF. */
export class Client {
  /** "nombre=valor" de la cookie de sesión. */
  cookie = ''
  csrf = ''

  constructor(private baseUrl: string) {}

  async request<T = any>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {}
    if (this.cookie) headers.Cookie = this.cookie
    const csrf = options.csrf === undefined ? this.csrf : options.csrf
    if (csrf && method !== 'GET') headers['X-CSRF-Token'] = csrf
    let body = options.body
    if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.json)
    }
    const response = await fetch(`${this.baseUrl}/api/${path}`, {
      method,
      headers: { ...headers, ...options.headers },
      body,
    })

    // Puede haber varias cookies (borrado y nueva): vale la última.
    for (const setCookie of response.headers.getSetCookie()) {
      this.cookie = setCookie.split(';')[0]!
    }
    const text = await response.text()
    let data: any = null
    try {
      data = JSON.parse(text)
    } catch {
      // Respuesta no JSON: queda disponible en `text`.
    }
    if (data && typeof data.csrf === 'string') this.csrf = data.csrf
    return { status: response.status, data, text, headers: response.headers }
  }

  get<T = any>(path: string, options?: RequestOptions) {
    return this.request<T>('GET', path, options)
  }
  post<T = any>(path: string, json?: unknown, options?: RequestOptions) {
    return this.request<T>('POST', path, { json, ...options })
  }
  put<T = any>(path: string, json?: unknown, options?: RequestOptions) {
    return this.request<T>('PUT', path, { json, ...options })
  }
  delete<T = any>(path: string, options?: RequestOptions) {
    return this.request<T>('DELETE', path, options)
  }
}

export interface StartOptions {
  /** Valores que sustituyen a los de config.php (p. ej. setup_key o db_pass). */
  config?: Record<string, string | number>
  /** Directivas php.ini para el servidor (p. ej. post_max_size). */
  ini?: Record<string, string>
}

export interface TestApi {
  baseUrl: string
  /** Carpeta `uploads` que usa este servidor (temporal). */
  uploadsDir: string
  /** Carpeta de sesiones de este servidor (temporal). */
  sessionsDir: string
  /** Recrea la base desde schema.sql y vacía uploads. */
  reset(): void
  /** SQL sobre la base de pruebas. */
  sql(query: string): string[][]
  /** Cliente nuevo sin sesión. */
  client(): Client
  /** Inserta un administrador directamente en la base. */
  createAdmin(usuario?: string, password?: string): void
  /** Inicia sesión y devuelve el cliente, su cookie y su token CSRF. */
  login(usuario?: string, password?: string): Promise<{ client: Client; cookie: string; csrf: string }>
  stop(): Promise<void>
}

function freePort(): Promise<number> {
  return new Promise((done, failed) => {
    const server = createServer()
    server.on('error', failed)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => (address && typeof address === 'object' ? done(address.port) : failed(new Error('sin puerto'))))
    })
  })
}

async function waitFor(url: string, child: ChildProcess, log: () => string): Promise<void> {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break
    try {
      await fetch(url)
      return
    } catch {
      await new Promise((done) => setTimeout(done, 50))
    }
  }
  child.kill()
  throw new Error(`El servidor PHP (${PHP}) no respondió. Define PHP_BIN con la ruta a php.exe.\n${log()}`)
}

const hashes = new Map<string, string>()

function passwordHash(password: string): string {
  let hash = hashes.get(password)
  if (!hash) {
    hash = execFileSync(PHP, ['-r', 'echo password_hash($argv[1], PASSWORD_DEFAULT);', '--', password], {
      encoding: 'utf8',
    }).trim()
    hashes.set(password, hash)
  }
  return hash
}

export async function startApi(options: StartOptions = {}): Promise<TestApi> {
  // reset() borra la base: solo se admiten nombres de prueba.
  if (!/^\w+_test$/.test(DB.name)) {
    throw new Error(`TEST_DB_NAME debe terminar en _test (es "${DB.name}").`)
  }

  const dir = mkdtempSync(join(tmpdir(), 'talento-api-'))
  const uploadsDir = join(dir, 'uploads')
  const sessionsDir = join(dir, 'sessions')
  const configFile = join(dir, 'config.php')
  const config: Record<string, string | number> = {
    db_host: DB.host,
    db_port: DB.port,
    db_name: DB.name,
    db_user: DB.user,
    db_pass: DB.pass,
    setup_key: SETUP_KEY,
    uploads_dir: uploadsDir,
    session_dir: sessionsDir,
    ...options.config,
  }
  const entries = Object.entries(config).map(
    ([key, value]) => `  ${phpString(key)} => ${typeof value === 'number' ? value : phpString(value)},`,
  )
  writeFileSync(configFile, `<?php\nreturn [\n${entries.join('\n')}\n];\n`)

  const reset = () => {
    mariadb(`DROP DATABASE IF EXISTS ${DB.name}; CREATE DATABASE ${DB.name} CHARACTER SET utf8mb4;`, null)
    mariadb(readFileSync(SCHEMA, 'utf8'))
    rmSync(uploadsDir, { recursive: true, force: true })
    mkdirSync(uploadsDir, { recursive: true })
  }
  reset()

  const port = await freePort()
  const baseUrl = `http://127.0.0.1:${port}`
  // Como en producción, los errores no se imprimen (tampoco los de arranque).
  const ini = { display_errors: '0', display_startup_errors: '0', 'session.save_path': dir, ...options.ini }
  const iniArgs = Object.entries(ini).flatMap(([key, value]) => ['-d', `${key}=${value}`])

  let output = ''
  const child = spawn(PHP, [...iniArgs, '-S', `127.0.0.1:${port}`, '-t', 'public', 'scripts/dev-router.php'], {
    cwd: ROOT,
    env: { ...process.env, APP_CONFIG: configFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  child.on('error', (error) => (output += error.message))
  await waitFor(`${baseUrl}/api/auth.php`, child, () => output)

  const api: TestApi = {
    baseUrl,
    uploadsDir,
    sessionsDir,
    reset,
    sql: (query) => mariadb(query),
    client: () => new Client(baseUrl),
    createAdmin(usuario = ADMIN.usuario, password = ADMIN.password) {
      mariadb(
        `INSERT INTO admins (usuario, password_hash) VALUES (${sqlString(usuario)}, ${sqlString(passwordHash(password))});`,
      )
    },
    async login(usuario = ADMIN.usuario, password = ADMIN.password) {
      const client = new Client(baseUrl)
      await client.get('auth.php')
      const response = await client.post('auth.php?action=login', { usuario, password })
      if (response.status !== 200) {
        throw new Error(`No se pudo iniciar sesión (${response.status}): ${response.text}\n${output}`)
      }
      return { client, cookie: client.cookie, csrf: client.csrf }
    },
    async stop() {
      if (child.exitCode === null) {
        const closed = new Promise((done) => child.once('exit', done))
        child.kill()
        await closed
      }
      rmSync(dir, { recursive: true, force: true })
    },
  }
  return api
}
