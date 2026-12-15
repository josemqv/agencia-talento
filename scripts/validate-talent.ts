/**
 * npm run validate:talent [-- <carpeta>]
 *
 * Comprueba los datos de todas las carpetas de client-assets (o de la indicada) con
 * las mismas reglas que la carga inicial, sin escribir nada.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const assets = fileURLToPath(new URL('../client-assets', import.meta.url))
const hasTalent = (folder: string) => readdirSync(folder).some((name) => /^talento\.(csv|xlsx|json)$/i.test(name))

const folders = process.argv.slice(2)
if (!folders.length) {
  if (hasTalent(assets)) folders.push(assets)
  for (const entry of readdirSync(assets, { withFileTypes: true })) {
    if (entry.isDirectory() && hasTalent(join(assets, entry.name))) folders.push(join(assets, entry.name))
  }
}
if (!folders.length) {
  console.error('No hay ningún archivo talento.csv, talento.xlsx o talento.json en client-assets.')
  process.exitCode = 1
}
for (const folder of folders) {
  console.log(`\n${folder}`)
  const script = fileURLToPath(new URL('seed-from-assets.ts', import.meta.url))
  const { status } = spawnSync(process.execPath, [script, folder, '--check'], { stdio: 'inherit' })
  if (status !== 0) process.exitCode = 1
}
