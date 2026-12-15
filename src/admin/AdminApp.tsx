import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { ErrorState, Loading } from '../components/States'
import { apiGet, setSessionExpiredHandler } from '../lib/api'
import type { AuthState } from '../lib/types'
import Categories from './Categories'
import Events from './Events'
import Layout from './Layout'
import Login from './Login'
import Password from './Password'
import Services from './Services'
import Settings from './Settings'
import Setup from './Setup'
import Importer from './Importer'
import TalentForm from './TalentForm'
import TalentList from './TalentList'
import { focusById, PAGE_TITLE_ID } from './ui'

/** `expired`: había sesión y caducó; el panel se conserva oculto debajo del acceso. */
type Status = 'loading' | 'setup' | 'login' | 'in' | 'expired'

export default function AdminApp() {
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setError('')
    apiGet<AuthState>('auth.php').then(
      (auth) => setStatus(auth.needs_setup ? 'setup' : auth.authenticated ? 'in' : 'login'),
      (failure: Error) => setError(failure.message),
    )
  }, [])

  useEffect(load, [load])

  useEffect(() => {
    // Primero el token nuevo (ver docs/api.md) y después el acceso.
    setSessionExpiredHandler(() => {
      const expire = () => setStatus((current) => (current === 'in' ? 'expired' : current))
      apiGet('auth.php').then(expire, expire)
    })
    return () => setSessionExpiredHandler(null)
  }, [])

  // Al volver a entrar, el foco regresa adonde estaba en el panel o, si eso ya no
  // existe, al título. Se anota con cada foco: al ocultarlo se pierde.
  const lastFocus = useRef<Element | null>(null)
  const wasExpired = useRef(false)
  useEffect(() => {
    if (status === 'expired') wasExpired.current = true
    if (status !== 'in' || !wasExpired.current) return
    wasExpired.current = false
    const target = lastFocus.current
    if (target?.isConnected) (target as HTMLElement).focus()
    else focusById(PAGE_TITLE_ID)
  }, [status])

  // El panel no debe aparecer en buscadores.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.append(meta)
    document.title = 'Panel de la agencia'
    return () => meta.remove()
  }, [])

  if (error) {
    return (
      <main className="mx-auto max-w-md p-4">
        <ErrorState message={error} onRetry={load} />
      </main>
    )
  }
  if (status === 'loading') return <Loading />
  if (status === 'setup') return <Setup onDone={() => setStatus('in')} />
  if (status === 'login') return <Login onLogin={() => setStatus('in')} />

  return (
    <>
      <div hidden={status !== 'in'} onFocus={(event) => (lastFocus.current = event.target)}>
        <Routes>
          <Route element={<Layout onLogout={() => setStatus('login')} />}>
            <Route index element={<TalentList />} />
            <Route path="talento" element={<Navigate to="/admin" replace />} />
            <Route path="importar" element={<Importer />} />
            <Route path="talento/nuevo" element={<TalentForm />} />
            <Route path="talento/:id" element={<TalentForm />} />
            <Route path="servicios" element={<Services />} />
            <Route path="eventos" element={<Events />} />
            <Route path="categorias" element={<Categories />} />
            <Route path="configuracion" element={<Settings />} />
            <Route path="ajustes" element={<Navigate to="/admin/configuracion" replace />} />
            <Route path="contrasena" element={<Password />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>
        </Routes>
      </div>
      {status === 'expired' && <Login expired onLogin={() => setStatus('in')} />}
    </>
  )
}
