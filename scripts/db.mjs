// Arranca MariaDB con los datos locales del proyecto (usuario root sin clave, solo 127.0.0.1).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dataDir = resolve(root, process.env.DB_DATA_DIR || '.local/mariadb-data')
const port = Number(process.env.DB_PORT || 3307)
const windowsDefault = 'C:/Program Files/MariaDB 11.8/bin/mariadbd.exe'
const bin = process.env.MARIADBD_BIN || (existsSync(windowsDefault) ? windowsDefault : 'mariadbd')

if (!existsSync(dataDir)) {
  console.error(`No existe ${dataDir}. Créalo con: mariadb-install-db --datadir="${dataDir}"`)
  process.exit(1)
}

const probe = connect({ host: '127.0.0.1', port })
probe.on('connect', () => {
  probe.destroy()
  console.log(`Ya hay un servidor escuchando en 127.0.0.1:${port}; no se arranca otro.`)
})
probe.on('error', () => {
  const args = [
    '--no-defaults',
    `--datadir=${dataDir}`,
    `--port=${port}`,
    '--bind-address=127.0.0.1',
    '--console',
  ]
  const child = spawn(bin, args, { stdio: 'inherit' })
  child.on('error', (error) => {
    console.error(`No se pudo ejecutar MariaDB (${bin}): ${error.message}`)
    console.error('Define MARIADBD_BIN con la ruta a mariadbd.')
    process.exit(1)
  })
  child.on('exit', (code) => process.exit(code ?? 1))
})
