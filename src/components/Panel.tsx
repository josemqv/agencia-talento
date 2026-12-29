import { AnimatePresence, m } from 'framer-motion'
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { SUAVE } from './Reveal'

interface Props {
  open: boolean
  onClose: () => void
  label: string
  /** 'right': cajón lateral. 'full': pantalla completa. */
  side?: 'right' | 'full'
  className?: string
  onKeyDown?: (event: KeyboardEvent) => void
  /** Ya cerrado del todo y con el foco devuelto. */
  onExited?: () => void
  children: ReactNode
}

/**
 * Ventana sobre la página (casting, visor de fotos, menú). Es un <dialog> nativo: el
 * navegador encierra el foco, cierra con Escape y devuelve el foco al botón que la abrió.
 */
export default function Panel({ open, onExited, ...props }: Props) {
  return <AnimatePresence onExitComplete={onExited}>{open && <Ventana key="ventana" {...props} />}</AnimatePresence>
}

function Ventana({ onClose, label, side = 'right', className = '', onKeyDown, children }: Omit<Props, 'open' | 'onExited'>) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    // jsdom no implementa showModal.
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => dialog.close?.()
  }, [])
  const right = side === 'right'
  return (
    <m.dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={onKeyDown}
      initial="cerrado"
      animate="abierto"
      exit="cerrado"
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-clip bg-transparent text-tinta backdrop:bg-transparent"
    >
      <m.div
        aria-hidden="true"
        className="absolute inset-0 bg-tinta/55"
        variants={{ cerrado: { opacity: 0 }, abierto: { opacity: 1 } }}
        transition={{ duration: 0.4 }}
        onClick={onClose}
      />
      <m.div
        className={`absolute inset-y-0 right-0 flex w-full flex-col ${right ? 'max-w-lg' : ''} ${className}`}
        variants={right ? { cerrado: { x: '100%' }, abierto: { x: 0 } } : { cerrado: { opacity: 0 }, abierto: { opacity: 1 } }}
        transition={{ duration: right ? 0.55 : 0.4, ease: SUAVE }}
      >
        {children}
      </m.div>
    </m.dialog>
  )
}
