// Ejecuta PHP con los argumentos recibidos: usa PHP_BIN si existe, si no `php` del PATH.
import { spawn } from 'node:child_process'

const bin = process.env.PHP_BIN || 'php'
const child = spawn(bin, process.argv.slice(2), { stdio: 'inherit' })

child.on('error', (error) => {
  console.error(`No se pudo ejecutar PHP (${bin}): ${error.message}`)
  console.error('Agrega php al PATH o define PHP_BIN con la ruta a php.exe.')
  process.exit(1)
})
child.on('exit', (code) => process.exit(code ?? 1))
