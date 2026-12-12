import { useState, type FormEvent, type ReactNode } from 'react'
import { apiSend } from '../lib/api'
import { ErrorMessage, PANEL, TextField } from './ui'

/** Marco de las pantallas sin sesión: acceso e instalación. */
export function AuthScreen({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen content-center justify-items-center bg-cobalto px-4 py-10">
      <div className={`${PANEL} w-full max-w-md`}>
        <h1 className="titular text-3xl">{title}</h1>
        {intro && <p className="mt-2">{intro}</p>}
        <div className="mt-5">{children}</div>
        <a href="/" className="enlace mt-4 inline-flex min-h-11 items-center">
          Ir a la web
        </a>
      </div>
    </main>
  )
}

export default function Login({ expired, onLogin }: { expired?: boolean; onLogin: () => void }) {
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await apiSend('POST', 'auth.php?action=login', { usuario, password })
      onLogin()
    } catch (failure) {
      setError((failure as Error).message)
      setBusy(false)
    }
  }

  return (
    <AuthScreen
      title="Panel de la agencia"
      intro={expired ? 'Tu sesión terminó. Vuelve a entrar: lo que estabas escribiendo sigue ahí.' : undefined}
    >
      <form onSubmit={submit} className="grid gap-4">
        <TextField label="Usuario" value={usuario} onChange={setUsuario} autoComplete="username" autoCapitalize="none" required autoFocus />
        <TextField label="Contraseña" type="password" value={password} onChange={setPassword} autoComplete="current-password" required />
        <ErrorMessage>{error}</ErrorMessage>
        <button type="submit" className="btn btn-cobalto" aria-disabled={busy}>
          Entrar
        </button>
      </form>
    </AuthScreen>
  )
}
