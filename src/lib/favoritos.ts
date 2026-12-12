// Favoritos del visitante: solo en su navegador, sin cuentas ni datos en el servidor.
import { useSyncExternalStore } from 'react'

const KEY = 'favoritos'
const listeners = new Set<() => void>()

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return memory
  }
}
let memory = ''

function write(ids: number[]) {
  memory = ids.join(',')
  try {
    localStorage.setItem(KEY, memory)
  } catch {
    // Almacenamiento bloqueado: se conservan mientras la página siga abierta.
  }
  listeners.forEach((notify) => notify())
}

const parse = (raw: string) => raw.split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0)

function subscribe(notify: () => void) {
  listeners.add(notify)
  window.addEventListener('storage', notify)
  return () => {
    listeners.delete(notify)
    window.removeEventListener('storage', notify)
  }
}

export function useFavoritos() {
  const ids = parse(useSyncExternalStore(subscribe, read))
  return {
    ids,
    has: (id: number) => ids.includes(id),
    // Se lee lo guardado en el momento: dos toques seguidos no se pisan.
    toggle: (id: number) => {
      const current = parse(read())
      write(current.includes(id) ? current.filter((other) => other !== id) : [...current, id])
    },
    keep: (valid: number[]) => write(ids.filter((id) => valid.includes(id))),
    clear: () => write([]),
  }
}
