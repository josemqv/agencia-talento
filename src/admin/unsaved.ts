import { useEffect } from 'react'

const QUESTION = 'Tienes cambios sin guardar. ¿Salir sin guardarlos?'

let dirtyForms = 0

/** Para acciones que abandonan el formulario sin ser un enlace (cerrar sesión). */
export const confirmLeave = () => dirtyForms === 0 || window.confirm(QUESTION)

/**
 * Avisa antes de perder lo escrito: al cerrar o recargar la página y al pulsar un
 * enlace. El botón "atrás" del navegador no se puede interceptar con BrowserRouter.
 */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    dirtyForms++
    const unload = (event: BeforeUnloadEvent) => event.preventDefault()
    // En fase de captura sobre document: corre antes que el enrutador.
    const click = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]')
      if (!link || link.getAttribute('target') === '_blank' || link.getAttribute('href')!.startsWith('#')) return
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!window.confirm(QUESTION)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', click, true)
    return () => {
      dirtyForms--
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', click, true)
    }
  }, [dirty])
}
