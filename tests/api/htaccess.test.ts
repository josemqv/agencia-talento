/**
 * No hay Apache en las pruebas: se evalúan las reglas de public/.htaccess con un
 * intérprete mínimo de RewriteCond/RewriteRule/FilesMatch/RedirectMatch. Sirve para detectar
 * regresiones en los patrones; el comportamiento real se comprueba en el hosting.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const lines = readFileSync(join(resolve(import.meta.dirname, '../..'), 'public/.htaccess'), 'utf8')
  .split('\n')
  .map((line) => line.trim())

interface Request {
  https?: boolean
  proto?: string
  host?: string
  /** Archivos que existen en la carpeta publicada. */
  files?: string[]
  /** false: el servidor no tiene mod_rewrite. */
  rewrite?: boolean
}

const DIST = ['index.html', 'modelo.php', 'sitemap.php', 'robots.php', 'api/talent.php', 'api/lib/db.php', 'api/config.php', 'assets/app.js']

/** "403", "301 <url>", o el archivo que acaba sirviéndose. */
function route(path: string, request: Request = {}): string {
  const { https = true, proto = '', host = 'agencia.example', files = DIST, rewrite = true } = request
  const relative = path.replace(/^\//, '')

  const filesMatch = lines.find((line) => line.startsWith('<FilesMatch'))!
  const denied = new RegExp(/"\(\?i\)(.*)"/.exec(filesMatch)![1]!, 'i')
  if (denied.test(relative.split('/').pop()!)) return '403'

  // mod_alias actúa después de mod_rewrite, y sobre la ruta pedida.
  const redirect = (served: string) => {
    for (const line of lines) {
      const match = /^RedirectMatch (\d{3}) "\(\?i\)(.*)"$/.exec(line)
      if (match && new RegExp(match[2]!, 'i').test(path)) return match[1]!
    }
    return served
  }
  if (!rewrite) return redirect(relative)

  const variables: Record<string, string> = {
    HTTPS: https ? 'on' : 'off',
    'HTTP:X-Forwarded-Proto': proto,
    HTTP_HOST: host,
    REQUEST_URI: path,
    REQUEST_FILENAME: relative,
  }
  const expand = (text: string) => text.replace(/%\{([^}]+)\}/g, (_, name: string) => variables[name]!)

  let conditions = true
  for (const line of lines) {
    const [directive, first = '', second = '', third = ''] = line.split(/\s+/)
    if (directive === 'RewriteCond') {
      const value = expand(first)
      const negated = second.startsWith('!')
      const test = negated ? second.slice(1) : second
      let result: boolean
      if (test === '-f') result = files.includes(value)
      else if (test.startsWith('=')) result = value === test.slice(1)
      else result = new RegExp(test, third.includes('NC') ? 'i' : '').test(value)
      conditions &&= result !== negated
    } else if (directive === 'RewriteRule') {
      const applies = conditions && new RegExp(first, third.includes('NC') ? 'i' : '').test(relative)
      conditions = true
      if (!applies) continue
      if (third.includes('F')) return '403'
      if (third.includes('R=301')) return `301 ${expand(second)}`
      return redirect(second === '-' ? relative : second)
    }
  }
  return redirect(relative)
}

describe('.htaccess', () => {
  it.each([
    '/api/config.php',
    '/api/CONFIG.PHP',
    '/api/config.example.php',
    '/api/config.php.bak',
    '/api/config-copia.php',
    '/api/lib/db.php',
    '/api/LIB/auth.php',
    '/api//lib/db.php',
    '/api/.user.ini',
    '/.git/config',
    '/.htaccess',
    '/.gitignore',
    '/uploads/.htaccess',
    '/.env',
    '/schema.sql',
    '/database/seed.SQL',
  ])('bloquea %s', (path) => {
    expect(route(path)).toBe('403')
    expect(route(path, { files: [...DIST, path.slice(1)] })).toBe('403')
  })

  it.each(['/.git/HEAD', '/.GIT/index', '/.git/refs/heads/deploy', '/api/lib/db.php', '/api//LIB/auth.php'])(
    'sin mod_rewrite, %s responde 404',
    (path) => expect(route(path, { rewrite: false })).toBe('404'),
  )

  it.each(['/uploads/x.php', '/uploads/talent/A/x.PHTML', '/uploads/logo/x.phar', '/uploads/x.php7', '/uploads/x.php/y'])(
    'no ejecuta %s',
    (path) => {
      for (const rewrite of [true, false]) {
        expect(route(path, { rewrite, files: [...DIST, path.slice(1)] })).toBe('403')
      }
    },
  )

  it('las fotos se siguen entregando', () => {
    for (const rewrite of [true, false]) {
      expect(route('/uploads/talent/A/foto.webp', { rewrite })).toBe('uploads/talent/A/foto.webp')
    }
  })

  it('manda los perfiles a modelo.php', () => {
    for (const path of ['/modelo/ana-mora', '/modelo/ana-mora/og.jpg', '/modelo/x/']) {
      expect(route(path)).toBe('modelo.php')
    }
  })

  it('manda las páginas públicas a modelo.php, para que lleven sus etiquetas', () => {
    for (const path of ['/', '/catalogo', '/catalogo/', '/servicios', '/agencia', '/postulate', '/privacidad', '/terminos', '/portada.jpg']) {
      expect(route(path)).toBe('modelo.php')
    }
  })

  it('genera el mapa del sitio y robots.txt con PHP', () => {
    expect(route('/sitemap.xml')).toBe('sitemap.php')
    expect(route('/robots.txt')).toBe('robots.php')
  })

  it('manda las rutas de la aplicación a index.html', () => {
    for (const path of ['/admin', '/admin/', '/admin/ajustes', '/seleccion']) {
      expect(route(path)).toBe('index.html')
    }
  })

  it('manda lo desconocido a modelo.php, que responde 404', () => {
    for (const path of ['/no-existe', '/administrador', '/modelo', '/catalogo/otra']) {
      expect(route(path)).toBe('modelo.php')
    }
  })

  it('entrega los archivos que existen y no disfraza los que faltan', () => {
    for (const path of ['/api/talent.php', '/assets/app.js', '/index.html', '/modelo.php']) {
      expect(route(path)).toBe(path.slice(1))
    }
    for (const path of ['/api/nada.php', '/uploads/talent/A/falta.webp', '/assets/viejo.js']) {
      expect(route(path)).toBe(path.slice(1))
    }
    expect(route('/.well-known/acme-challenge/abc123', { https: false })).toBe('.well-known/acme-challenge/abc123')
  })

  it('redirige a HTTPS solo cuando la petición llegó sin cifrar', () => {
    expect(route('/modelo/ana', { https: false })).toBe('301 https://agencia.example/modelo/ana')
    expect(route('/', { https: false, proto: 'http' })).toBe('301 https://agencia.example/')
    expect(route('/catalogo', { https: false, proto: 'https' })).toBe('modelo.php')
    expect(route('/catalogo', { https: false, host: 'localhost:8080' })).toBe('modelo.php')
  })
})
