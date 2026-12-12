/** Error de la API: el mensaje ya está en español y se puede mostrar tal cual. */
export class ApiFailure extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiFailure'
    this.status = status
  }
}

const NO_CONNECTION = 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.'
const BAD_REPLY = 'El servidor no respondió como se esperaba. Inténtalo de nuevo.'

/** Último token recibido de auth.php (ver docs/api.md). */
let csrf = ''
let onExpired: (() => void) | null = null

/** El panel se registra para volver al acceso cuando la sesión caduca. */
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onExpired = handler
}

const loginListeners = new Set<() => void>()

/** Avisa cuando se vuelve a entrar. Devuelve cómo darse de baja. */
export function onLogin(listener: () => void) {
  loginListeners.add(listener)
  return () => void loginListeners.delete(listener)
}

/** Solo para las pruebas: olvida el token entre una y otra. */
export function resetApi() {
  csrf = ''
  onExpired = null
  loginListeners.clear()
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, { credentials: 'same-origin', ...init })
  } catch {
    throw new ApiFailure(NO_CONNECTION, 0)
  }
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new ApiFailure(BAD_REPLY, response.status)
  }
  if (!response.ok) {
    // En el acceso, 401 significa credenciales erróneas, no sesión caducada.
    if (response.status === 401 && !path.includes('action=login')) onExpired?.()
    const message = (data as { error?: unknown } | null)?.error
    throw new ApiFailure(typeof message === 'string' ? message : BAD_REPLY, response.status)
  }
  const token = (data as { csrf?: unknown } | null)?.csrf
  if (typeof token === 'string') csrf = token
  if (path.includes('action=login')) loginListeners.forEach((listener) => listener())
  return data as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' })
}

export async function apiSend<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const send = () => {
    const headers: Record<string, string> = { 'X-CSRF-Token': csrf }
    const isForm = body instanceof FormData
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
    return request<T>(path, {
      method,
      headers,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    })
  }

  if (!csrf) await apiGet('auth.php')
  try {
    return await send()
  } catch (error) {
    // Otra pestaña pudo cambiar el token: se pide el actual y se reintenta una vez.
    // Un 403 no llega a escribir nada, así que repetir es seguro.
    if (!(error instanceof ApiFailure) || error.status !== 403 || path.includes('action=setup')) throw error
    await apiGet('auth.php')
    return send()
  }
}
