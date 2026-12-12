import { vi } from 'vitest'

export interface Call {
  method: string
  /** Ruta sin el prefijo /api/, p. ej. `talent.php?admin=1`. */
  path: string
  headers: Record<string, string>
  body: unknown
}

type Reply = { status: number; body: unknown }
type Route = unknown | Reply | ((call: Call) => unknown | Reply | Promise<unknown>)

const REPLY = Symbol('reply')

/** Respuesta con código distinto de 200. */
export function reply(status: number, body: unknown) {
  return { [REPLY]: true, status, body }
}

const isReply = (value: unknown): value is Reply =>
  typeof value === 'object' && value !== null && REPLY in value

/** Sustituye fetch por una tabla `"GET talent.php" -> respuesta`. */
export function mockApi(routes: Record<string, Route>) {
  const calls: Call[] = []
  const fetchMock = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const call: Call = {
      method: (init.method ?? 'GET').toUpperCase(),
      path: String(input).replace(/^\/api\//, ''),
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
    }
    calls.push(call)
    const key = `${call.method} ${call.path}`
    if (!(key in routes)) throw new Error(`Petición no prevista en la prueba: ${key}`)
    let result = routes[key]
    if (typeof result === 'function') result = await result(call)
    const status = isReply(result) ? result.status : 200
    const body = isReply(result) ? result.body : result
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    calls,
    routes,
    find: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path),
  }
}
