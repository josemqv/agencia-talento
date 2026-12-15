// "Tu casting": los perfiles elegidos, guardados solo en el navegador del visitante.
// Se guarda el código (MOD-01) porque es lo que viaja en el enlace para compartir.
import { useSyncExternalStore } from 'react'

const KEY = 'casting'
const MAX = 50
const listeners = new Set<() => void>()
let memory = ''

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return memory
  }
}

function write(codes: string[]) {
  memory = codes.slice(0, MAX).join(',')
  try {
    localStorage.setItem(KEY, memory)
  } catch {
    // Almacenamiento bloqueado: se conservan mientras la página siga abierta.
  }
  listeners.forEach((notify) => notify())
}

/** Códigos válidos y sin repetir de una lista separada por comas. */
export const parseCodes = (raw: string) => [
  ...new Set(raw.split(',').map((code) => code.trim()).filter((code) => /^[A-Za-z0-9_-]{1,40}$/.test(code))),
]

/** Enlace que abre la misma selección en otro dispositivo. */
export const shareUrl = (codes: string[]) => `${window.location.origin}/catalogo?casting=${codes.join(',')}`

function subscribe(notify: () => void) {
  listeners.add(notify)
  window.addEventListener('storage', notify)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('storage', notify)
  }
}

// Se lee lo guardado en el momento: dos toques seguidos no se pisan.
export const addCodes = (codes: string[]) => write(parseCodes([read(), ...codes].join(',')))

export function toggleCode(code: string) {
  const current = parseCodes(read())
  write(current.includes(code) ? current.filter((other) => other !== code) : [...current, code])
}

/** Olvida los que ya no están publicados. */
export function keepCodes(valid: string[]) {
  const current = parseCodes(read())
  const kept = current.filter((code) => valid.includes(code))
  if (kept.length !== current.length) write(kept)
}

export const clearCodes = () => write([])

export const useCasting = () => parseCodes(useSyncExternalStore(subscribe, read))
