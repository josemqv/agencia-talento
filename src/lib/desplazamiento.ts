// Posición de la página cuando el contenido llega después (la API responde tras pintar):
// ir a un anclaje o volver a donde se estaba al pulsar "atrás".
const ESPERA_MS = 4000
const GESTOS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/**
 * Coloca la página con `colocar` y la recoloca cada vez que cambia de alto, hasta que
 * devuelve true, la persona toma el control o pasan unos segundos. Devuelve cómo pararlo.
 */
export function colocarMientrasCarga(colocar: () => boolean): () => void {
  if (colocar() || typeof ResizeObserver === 'undefined') return () => {}
  const observer = new ResizeObserver(() => {
    if (colocar()) parar()
  })
  const timer = setTimeout(parar, ESPERA_MS)
  function parar() {
    observer.disconnect()
    clearTimeout(timer)
    for (const gesto of GESTOS) window.removeEventListener(gesto, parar)
  }
  for (const gesto of GESTOS) window.addEventListener(gesto, parar, { passive: true })
  observer.observe(document.body)
  return parar
}

/** Altura a la que se dejó cada entrada del historial, mientras la página siga abierta. */
const alturas = new Map<string, number>()
export const recordarAltura = (key: string) => void alturas.set(key, window.scrollY)

/** Vuelve a la altura guardada en cuanto la página es lo bastante larga. */
export function volverAAltura(key: string): (() => void) | undefined {
  const top = alturas.get(key)
  if (!top) return undefined
  return colocarMientrasCarga(() => {
    document.documentElement.scrollTo?.({ top, behavior: 'instant' })
    return Math.abs(window.scrollY - top) < 2
  })
}
