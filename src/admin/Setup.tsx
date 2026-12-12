import { useState, type FormEvent } from 'react'
import { apiSend } from '../lib/api'
import { AuthScreen } from './Login'
import { MISMATCH, PASSWORD_HINT, PASSWORD_RULES } from './passwordRules'
import { ErrorMessage, TextField } from './ui'

/** Primera instalación: solo aparece mientras no hay ningún administrador. */
export default function Setup({ onDone }: { onDone: () => void }) {
  const [values, setValues] = useState({ setup_key: '', usuario: '', password: '', repeat: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const bind = (key: keyof typeof values) => ({
    value: values[key],
    onChange: (value: string) => setValues((previous) => ({ ...previous, [key]: value })),
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (values.password !== values.repeat) return setError(MISMATCH)
    setError('')
    setBusy(true)
    const { repeat: _repeat, ...body } = values
    try {
      await apiSend('POST', 'auth.php?action=setup', body)
      onDone()
    } catch (failure) {
      setError((failure as Error).message)
      setBusy(false)
    }
  }

  return (
    <AuthScreen title="Primera configuración" intro="Crea la cuenta con la que vas a administrar la web.">
      <form onSubmit={submit} className="grid gap-4">
        <TextField
          label="Llave de instalación"
          hint="Es el valor setup_key del archivo config.php del servidor."
          type="password"
          autoComplete="off"
          required
          {...bind('setup_key')}
        />
        <TextField label="Usuario" autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={60} {...bind('usuario')} />
        <TextField label="Contraseña" hint={PASSWORD_HINT} {...PASSWORD_RULES} {...bind('password')} />
        <TextField label="Repite la contraseña" {...PASSWORD_RULES} {...bind('repeat')} />
        <ErrorMessage>{error}</ErrorMessage>
        <button type="submit" className="btn btn-cobalto" aria-disabled={busy}>
          Crear administrador
        </button>
      </form>
    </AuthScreen>
  )
}
