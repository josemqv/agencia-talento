// Lo que no debe salir del equipo: ni en dist/ ni por el servidor de Vite.
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { describe, expect, it } from 'vitest'
import { isExcluded } from '../../vite.config'

describe('copia de public/ a dist/', () => {
  it.each([
    'api/config.php',
    'api/Config.PHP',
    'api/config.php.bak',
    'api/config.local.php',
    'api/config-copia.php',
    'api/config_old.php',
    'api/config copy.php',
    'api\\config.php',
    'uploads',
    'api/.gitkeep',
  ])('excluye %s', (path) => expect(isExcluded(path)).toBe(true))

  it.each(['api/config.example.php', 'api/.user.ini', '.htaccess', '.gitignore', 'modelo.php', 'api/lib/db.php'])(
    'incluye %s',
    (path) => expect(isExcluded(path)).toBe(false),
  )
})

describe('servidor de desarrollo', () => {
  it('no entrega ningún archivo api/config*', async () => {
    const server = await createServer({
      configFile: resolve(import.meta.dirname, '../../vite.config.ts'),
      logLevel: 'silent',
      server: { port: 5391, host: '127.0.0.1' },
    })
    try {
      await server.listen()
      const base = server.resolvedUrls!.local[0]!
      for (const path of ['public/api/config.example.php', 'public/api/config.example.php?raw']) {
        const response = await fetch(base + path)
        expect(response.status).toBe(403)
        expect(await response.text()).not.toContain('db_pass')
      }
    } finally {
      await server.close()
    }
  }, 30_000)
})
