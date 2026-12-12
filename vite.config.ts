import { cpSync, existsSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const API = 'http://localhost:8000'

/** Rutas de public/ que nunca deben llegar a dist/: fotos subidas y secretos. */
export function isExcluded(path: string): boolean {
  const p = path.replaceAll('\\', '/').toLowerCase()
  if (p === 'uploads' || p.endsWith('/.gitkeep')) return true
  // config.php y cualquier copia (config.php.bak, config-copia.php...), salvo el ejemplo.
  return p.startsWith('api/config') && p !== 'api/config.example.php'
}

/** Sustituye la copia de public/ de Vite, que no permite excluir archivos. */
function copyPublic(): Plugin {
  let publicDir: string
  let outDir: string
  return {
    name: 'copy-public-filtered',
    apply: 'build',
    configResolved(config) {
      publicDir = resolve(config.root, 'public')
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      if (!existsSync(publicDir)) return
      cpSync(publicDir, outDir, {
        recursive: true,
        filter: (source) => !isExcluded(relative(publicDir, source)),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), copyPublic()],
  build: { copyPublicDir: false },
  server: {
    // El servidor de Vite no debe entregar secretos (los primeros son los valores por defecto).
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/config.php*', '**/api/config*', '**/.local/**', '**/.talento-sessions/**'] },
    proxy: {
      '/api/': API,
      '/uploads/': API,
    },
  },
  test: {
    passWithNoTests: true,
    // groupOrder separa los grupos: api y seed comparten la base de datos de
    // pruebas, así que nunca se ejecutan a la vez ni en paralelo entre sí.
    projects: [
      {
        extends: true,
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['tests/web/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/web/setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'api',
          environment: 'node',
          include: ['tests/api/**/*.test.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'seed',
          environment: 'node',
          include: ['tests/seed/**/*.test.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
})
