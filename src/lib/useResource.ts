import { useCallback, useEffect, useState } from 'react'
import { ApiFailure, apiGet, onLogin } from './api'

interface State<T> {
  path: string
  data: T | null
  error: ApiFailure | null
}

/** Lee un recurso de la API y permite reintentar. */
export function useResource<T>(path: string) {
  const [state, setState] = useState<State<T>>({ path, data: null, error: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState((previous) => ({ path, data: previous.path === path ? previous.data : null, error: null }))
    apiGet<T>(path).then(
      (data) => active && setState({ path, data, error: null }),
      (error: ApiFailure) => active && setState({ path, data: null, error }),
    )
    return () => {
      active = false
    }
  }, [path, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  /** Cambia los datos ya cargados partiendo siempre de los últimos. */
  const update = useCallback(
    (change: (data: T) => T) =>
      setState((previous) => (previous.data === null ? previous : { ...previous, data: change(previous.data) })),
    [],
  )
  const current = state.path === path
  const data = current ? state.data : null
  const error = current ? state.error : null

  // Lo que falló por sesión caducada se vuelve a pedir al entrar de nuevo.
  useEffect(() => {
    if (error?.status === 401) return onLogin(reload)
  }, [error, reload])

  return { data, error, loading: data === null && error === null, reload, update }
}
