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
    const message = (data as { error?: unknown } | null)?.error
    throw new ApiFailure(typeof message === 'string' ? message : BAD_REPLY, response.status)
  }
  return data as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' })
}
