import { useState, type FormEvent } from 'react'
import { apiSend } from '../lib/api'
import { MISMATCH, PASSWORD_HINT, PASSWORD_RULES } from './passwordRules'
import { ErrorMessage, PageTitle, PANEL, Success, TextField } from './ui'

const EMPTY = { current: '', password: '', repeat: '' }

export default function Password() {
  const [values, setValues] = useState(EMPTY)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)

  const bind = (key: keyof typeof EMPTY) => ({
    value: values[key],
    onChange: (value: string) => setValues((previous) => ({ ...previous, [key]: value })),
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setSaved('')
    if (values.password !== values.repeat) return setError(MISMATCH)
    setError('')
    setBusy(true)
    try {
      await apiSend('POST', 'auth.php?action=password', { current: values.current, password: values.password })
      setValues(EMPTY)
      setSaved('Contraseña cambiada.')
    } catch (failure) {
      setError((failure as Error).message)
    }
    setBusy(false)
  }

  return (
    <>
      <PageTitle>Contraseña</PageTitle>
      <form onSubmit={submit} className={`${PANEL} grid max-w-md gap-4`}>
        <TextField label="Contraseña actual" type="password" autoComplete="current-password" required {...bind('current')} />
        <TextField label="Contraseña nueva" hint={PASSWORD_HINT} {...PASSWORD_RULES} {...bind('password')} />
        <TextField label="Repite la contraseña nueva" {...PASSWORD_RULES} {...bind('repeat')} />
        <ErrorMessage>{error}</ErrorMessage>
        <Success>{saved}</Success>
        <button type="submit" className="btn btn-cobalto" aria-disabled={busy}>
          Cambiar contraseña
        </button>
      </form>
    </>
  )
}
