import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { startApi, type Client, type StartOptions, type TestApi } from './setup'

const PHP = process.env.PHP_BIN || 'php'
const BASE = 'https://agencia.example'
/** Lo mínimo del index.html que compila Vite. */
const INDEX = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>Agencia de talento</title>
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`

const dir = mkdtempSync(join(tmpdir(), 'talento-preview-'))
const indexFile = join(dir, 'index.html')
writeFileSync(indexFile, INDEX)

const start = (config: StartOptions['config'] = {}) =>
  startApi({ config: { index_html: indexFile, base_url: `${BASE}/`, ...config } })

let api: TestApi
let admin: Client

beforeAll(async () => {
  api = await start()
})
beforeEach(async () => {
  api.reset()
  api.createAdmin()
  admin = (await api.login()).client
})
afterAll(async () => {
  await api?.stop()
  rmSync(dir, { recursive: true, force: true })
})

/** Imagen 900x1500 con la mitad superior transparente. */
function picture(format: 'png' | 'webp' = 'png'): Buffer {
  const code = `
    $i = imagecreatetruecolor(900, 1500);
    imagealphablending($i, false);
    imagesavealpha($i, true);
    imagefilledrectangle($i, 0, 0, 899, 1499, imagecolorallocatealpha($i, 0, 0, 0, 127));
    imagefilledrectangle($i, 0, 700, 899, 1499, imagecolorallocate($i, 30, 60, 200));
    image${format}($i);`
  return execFileSync(PHP, ['-r', code], { maxBuffer: 16 * 1024 * 1024 })
}

async function profile(fields: Record<string, unknown> = {}, withPhoto = true) {
  const created = await admin.post('talent.php', { codigo: 'A1', nombre: 'Ana Mora', ...fields })
  expect(created.status).toBe(201)
  if (withPhoto) {
    const data = new FormData()
    data.append('target', 'talent')
    data.append('id', String(created.data.id))
    data.append('files[]', new Blob([picture() as BlobPart]), 'foto.png')
    const uploaded = await admin.request('POST', 'upload.php', { body: data })
    expect(uploaded.status).toBe(201)
  }
  return created.data as { id: number; slug: string }
}

async function page(path: string, from: TestApi = api) {
  const response = await fetch(from.baseUrl + path)
  return { status: response.status, headers: response.headers, html: await response.text() }
}

/** fetch no deja cambiar Host. */
function withHost(baseUrl: string, path: string, host: string): Promise<string> {
  return new Promise((done, failed) => {
    const url = new URL(baseUrl)
    request({ host: url.hostname, port: url.port, path, headers: { Host: host } }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => (body += chunk))
      response.on('end', () => done(body))
    })
      .on('error', failed)
      .end()
  })
}

/** content="..." de la meta con ese property o name. */
const meta = (html: string, key: string) =>
  new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1]

describe('vista previa de un perfil', () => {
  it('inserta título, descripción y foto con direcciones absolutas', async () => {
    const { slug } = await profile({ ciudad: 'Cali', descripcion: 'Edecán con\nexperiencia en ferias.' })
    const { status, headers, html } = await page(`/modelo/${slug}`)

    expect(status).toBe(200)
    expect(headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(html).toContain('<title>Ana Mora | Agencia de talento</title>')
    expect(html.match(/<title>/g)).toHaveLength(1)
    expect(meta(html, 'og:title')).toBe('Ana Mora | Agencia de talento')
    expect(meta(html, 'og:description')).toBe('Edecán con experiencia en ferias.')
    expect(meta(html, 'description')).toBe('Edecán con experiencia en ferias.')
    expect(meta(html, 'og:url')).toBe(`${BASE}/modelo/${slug}`)
    expect(meta(html, 'og:image')).toMatch(new RegExp(`^${BASE}/modelo/${slug}/og\\.jpg\\?v=\\d+$`))
    expect(meta(html, 'og:image:type')).toBe('image/jpeg')
    expect(meta(html, 'og:image:width')).toBe('720')
    expect(meta(html, 'og:image:height')).toBe('1200')
    expect(meta(html, 'twitter:card')).toBe('summary_large_image')
    // La aplicación sigue arrancando.
    expect(html).toContain('<div id="root"></div>')
    expect(html).toContain('src="/assets/index-abc.js"')
  })

  it('usa el nombre de la agencia y, sin descripción, compone una', async () => {
    api.sql("UPDATE settings SET nombre_agencia = 'Talento Sur'")
    const { slug } = await profile({ ciudad: 'Cali' }, false)
    const { html } = await page(`/modelo/${slug}/`)

    expect(meta(html, 'og:title')).toBe('Ana Mora | Talento Sur')
    expect(meta(html, 'og:description')).toBe('Perfil de Ana Mora en Cali. Cotiza con Talento Sur.')
    expect(meta(html, 'og:image')).toBeUndefined()
    expect(meta(html, 'twitter:card')).toBe('summary')
  })

  it('escapa comillas, ángulos y secuencias de reemplazo', async () => {
    const { slug } = await profile(
      { nombre: 'A "<script>alert(1)</script> $1 \\0 & \'b\'', descripcion: '"><img src=x onerror=alert(2)>' },
      false,
    )
    const { html } = await page(`/modelo/${slug}`)

    expect(html).not.toContain('<script>alert')
    expect(html).not.toContain('<img src=x')
    expect(meta(html, 'og:title')).toBe(
      'A &quot;&lt;script&gt;alert(1)&lt;/script&gt; $1 \\0 &amp; &apos;b&apos; | Agencia de talento',
    )
    expect(meta(html, 'og:description')).toBe('&quot;&gt;&lt;img src=x onerror=alert(2)&gt;')
    expect(html).toContain('<title>A &quot;&lt;script&gt;')
  })

  it('recorta las descripciones largas', async () => {
    const { slug } = await profile({ descripcion: 'ñandú '.repeat(200) }, false)
    const description = meta((await page(`/modelo/${slug}`)).html, 'og:description')!
    expect([...description].length).toBeLessThanOrEqual(160)
    expect(description.endsWith('…')).toBe(true)
  })

  it('no incluye el contacto ni la tarifa', async () => {
    const { slug } = await profile(
      { tarifa: 'TARIFA-SECRETA', contacto: { telefono: '3001234567', email: 'privado@correo.example' } },
      false,
    )
    const { html } = await page(`/modelo/${slug}`)
    for (const secret of ['3001234567', 'privado@correo.example', 'TARIFA-SECRETA']) {
      expect(html).not.toContain(secret)
    }
  })

  it('un perfil oculto responde igual que uno inexistente, sin sus datos', async () => {
    const { slug } = await profile({ nombre: 'Persona Oculta', descripcion: 'Texto reservado', visible: false })
    const hidden = await page(`/modelo/${slug}`)
    const unknown = await page('/modelo/no-existe')

    expect(hidden.status).toBe(404)
    expect(unknown.status).toBe(404)
    expect(hidden.html).toBe(unknown.html)
    expect(hidden.html).not.toMatch(/Persona|Oculta|reservado|og:|\.jpg|\.webp/)
    expect(meta(hidden.html, 'robots')).toBe('noindex')
    expect(hidden.html).toContain('<div id="root"></div>')
  })

  it.each(['/modelo/', '/modelo/a/b', '/modelo/ana-mora/otra.jpg', '/modelo/ana_mora'])(
    'responde 404 a %s',
    async (path) => {
      await profile({}, false)
      expect((await page(path)).status).toBe(404)
    },
  )
})

describe('foto de la vista previa en JPEG', () => {
  it('se genera desde la foto principal, con lado máximo de 1200 px y poco peso', async () => {
    const { slug } = await profile()
    const response = await fetch(`${api.baseUrl}/modelo/${slug}/og.jpg?v=1`)
    const bytes = Buffer.from(await response.arrayBuffer())

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]))
    expect(bytes.length).toBeLessThan(300 * 1024)
    const file = join(dir, 'og.jpg')
    writeFileSync(file, bytes)
    // Tamaño y esquina superior: la transparencia queda blanca, no negra.
    const code = `[$w, $h] = getimagesize($argv[1]); $c = imagecolorat(imagecreatefromjpeg($argv[1]), 5, 5);
      echo "$w x $h ", $c > 0xf0f0f0 ? 'blanco' : 'otro';`
    expect(execFileSync(PHP, ['-r', code, '--', file], { encoding: 'utf8' })).toBe('720 x 1200 blanco')
  })

  it('no entrega la foto de un perfil oculto, inexistente o sin fotos', async () => {
    const hidden = await profile({ visible: false })
    const bare = await profile({ codigo: 'B2', nombre: 'Sin Foto' }, false)
    for (const slug of [hidden.slug, bare.slug, 'no-existe']) {
      const response = await page(`/modelo/${slug}/og.jpg`)
      expect(response.status).toBe(404)
      expect(response.headers.get('content-type')).not.toBe('image/jpeg')
    }
  })

  it('nunca lee un archivo de fuera de uploads', async () => {
    const { slug, id } = await profile({}, false)
    const outside = join(dir, 'fuera.webp')
    writeFileSync(outside, picture('webp'))
    const path = relative(api.uploadsDir, outside).replaceAll('\\', '/')
    api.sql(`INSERT INTO photos (talent_id, archivo, principal, orden) VALUES (${id}, '${path}', 1, 1)`)
    expect((await page(`/modelo/${slug}/og.jpg`)).status).toBe(404)
    expect(meta((await page(`/modelo/${slug}`)).html, 'og:image')).toBeUndefined()
  })
})

describe('direcciones y fallos', () => {
  it('con base_url ignora la cabecera Host', async () => {
    const { slug } = await profile()
    const html = await withHost(api.baseUrl, `/modelo/${slug}`, 'intruso.example')
    expect(html).not.toContain('intruso.example')
    expect(meta(html, 'og:url')).toBe(`${BASE}/modelo/${slug}`)
  })

  it('sin base_url solo acepta un Host con forma de dominio', async () => {
    const other = await start({ base_url: '' })
    try {
      api.sql("INSERT INTO talent (codigo, slug, nombre) VALUES ('A1', 'ana', 'Ana')")
      const good = await withHost(other.baseUrl, '/modelo/ana', 'mi-agencia.example:8080')
      expect(meta(good, 'og:url')).toBe('http://mi-agencia.example:8080/modelo/ana')
      for (const host of ['evil.example/x', 'a"><b>', 'user@evil.example', 'evil.example?x']) {
        const html = await withHost(other.baseUrl, '/modelo/ana', host)
        expect(meta(html, 'og:title')).toBe('Ana | Agencia de talento')
        expect(meta(html, 'og:url')).toBeUndefined()
        expect(html).not.toContain('evil')
        expect(html).not.toContain('<b>')
      }
    } finally {
      await other.stop()
    }
  })

  it('si falla la base de datos entrega la aplicación sin detalles', async () => {
    const other = await start({ db_pass: 'clave-equivocada', db_user: 'nadie' })
    try {
      const { status, html } = await page('/modelo/ana', other)
      expect(status).toBe(503)
      expect(html).toBe(readFileSync(indexFile, 'utf8'))
    } finally {
      await other.stop()
    }
  })
})

describe('páginas públicas', () => {
  const photo = 'https://images.unsplash.com/photo-1?w=1600&q=80'

  it('la portada usa el título y la descripción para buscadores, con su foto', async () => {
    api.sql(`UPDATE settings SET nombre_agencia = 'Sur', seo_titulo = 'Sur | Modelos', seo_descripcion = 'Agencia.', hero_imagen = '${photo}'`)
    const { status, html } = await page('/')
    expect(status).toBe(200)
    expect(html).toContain('<title>Sur | Modelos</title>')
    expect(html).toContain(`<link rel="canonical" href="${BASE}/" />`)
    expect(meta(html, 'description')).toBe('Agencia.')
    expect(meta(html, 'og:type')).toBe('website')
    expect(meta(html, 'og:image')).toBe('https://images.unsplash.com/photo-1?w=1200&amp;q=80&amp;fm=jpg&amp;fit=max')
  })

  it.each([
    ['/catalogo', 'Catálogo de talento | Sur'],
    ['/servicios/', 'Servicios para eventos | Sur'],
    ['/privacidad', 'Política de privacidad | Sur'],
  ])('%s tiene su propio título y dirección canónica', async (path, title) => {
    api.sql("UPDATE settings SET nombre_agencia = 'Sur'")
    const { html } = await page(path)
    expect(meta(html, 'og:title')).toBe(title)
    expect(html).toContain(`<link rel="canonical" href="${BASE}${path.replace(/\/$/, '')}" />`)
  })

  it('la foto de portada propia se entrega en JPEG', async () => {
    const data = new FormData()
    data.append('target', 'hero')
    data.append('files[]', new Blob([picture() as BlobPart]), 'portada.png')
    const uploaded = await admin.request('POST', 'upload.php', { body: data })
    expect(uploaded.status).toBe(201)
    expect(uploaded.data.hero_imagen).toMatch(/^hero\/[0-9a-f]+\.webp$/)
    expect(meta((await page('/')).html, 'og:image')).toMatch(new RegExp(`^${BASE}/portada\\.jpg\\?v=\\w+$`))
    expect((await fetch(`${api.baseUrl}/portada.jpg`)).headers.get('content-type')).toBe('image/jpeg')

    const removed = await admin.put('settings.php', { hero_imagen: null })
    expect(removed.data.hero_imagen).toBeNull()
    expect((await page('/portada.jpg')).status).toBe(404)
  })
})

describe('sitemap.xml y robots.txt', () => {
  it('lista las páginas y solo los perfiles visibles', async () => {
    api.sql("UPDATE settings SET privacidad = 'Texto'")
    await profile({}, false)
    await profile({ codigo: 'B2', nombre: 'Persona Oculta', visible: false }, false)
    const { status, headers, html } = await page('/sitemap.xml')
    expect(status).toBe(200)
    expect(headers.get('content-type')).toContain('application/xml')
    const urls = [...html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
    expect(urls).toContain(`${BASE}/`)
    expect(urls).toContain(`${BASE}/privacidad`)
    // Sin texto, la página legal no se anuncia.
    expect(urls).not.toContain(`${BASE}/terminos`)
    expect(urls.filter((url) => url!.includes('/modelo/'))).toEqual([`${BASE}/modelo/ana-mora`])
    expect(html).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/)
  })

  it('robots.txt bloquea el panel y la API y anuncia el mapa', async () => {
    const { html, headers } = await page('/robots.txt')
    expect(headers.get('content-type')).toContain('text/plain')
    expect(html).toContain('Disallow: /admin\nDisallow: /api/')
    expect(html).toContain(`Sitemap: ${BASE}/sitemap.xml`)
  })
})

describe('router de desarrollo', () => {
  it.each(['%3C', '%3E', '%22', '%2A', '%3F', '%7C'])('rechaza el carácter %s en la ruta', async (char) => {
    expect((await page(`/api/auth.php${char}`)).status).toBe(404)
    expect((await page(`/modelo/ana${char}`)).status).toBe(404)
  })

  it('sirve /modelo/ con la página y no otras rutas de public/', async () => {
    expect((await page('/modelo/no-existe')).html).toContain('<div id="root"></div>')
    expect((await page('/modelo.php')).html).not.toContain('<div id="root"></div>')
    expect((await page('/.htaccess')).status).toBe(404)
  })
})
