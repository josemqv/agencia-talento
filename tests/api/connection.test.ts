import { connect, createServer, type AddressInfo, type Server } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { startApi, type TestApi } from './setup'

// Puerta entre la API y MariaDB: cerrada, la conexión se rechaza (error 2002) igual que
// cuando el hosting llega a su límite de conexiones simultáneas.
let door: Server
let port: number
let api: TestApi

const open = () => new Promise<void>((done) => door.listen(port, '127.0.0.1', done))
const close = () => new Promise<void>((done) => door.close(() => done()))

beforeAll(async () => {
  door = createServer((socket) => {
    const db = connect(Number(process.env.TEST_DB_PORT || 3307), process.env.TEST_DB_HOST || '127.0.0.1')
    socket.on('error', () => db.destroy())
    db.on('error', () => socket.destroy())
    socket.pipe(db).pipe(socket)
  })
  port = 0
  await open()
  port = (door.address() as AddressInfo).port
  api = await startApi({ config: { db_host: '127.0.0.1', db_port: port } })
})
afterAll(async () => {
  await api?.stop()
  if (door.listening) await close()
})

it('espera y responde si la base rechaza la conexión solo un momento', async () => {
  await close()
  const reopened = new Promise((done) => setTimeout(done, 600)).then(open)
  const response = await api.client().get('talent.php')
  await reopened
  expect(response.status).toBe(200)
})

it('si la base sigue sin responder, se rinde con un 500 sin detalles', async () => {
  await close()
  const start = Date.now()
  const response = await api.client().get('talent.php')
  await open()
  expect(response.status).toBe(500)
  expect(response.text).not.toMatch(/PDO|SQLSTATE|127\.0\.0\.1/)
  expect(Date.now() - start).toBeLessThan(8000)
}, 15_000)
