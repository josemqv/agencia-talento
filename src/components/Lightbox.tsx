import { AnimatePresence, m } from 'framer-motion'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useRef } from 'react'
import { uploadUrl } from '../lib/media'
import type { Photo } from '../lib/types'
import Panel from './Panel'

interface Props {
  photos: Photo[]
  name: string
  /** Foto abierta o null si el visor está cerrado. */
  index: number | null
  onIndex: (index: number | null) => void
}

const CONTROL = 'grid size-12 place-items-center text-white/80 transition hover:text-white'

/** Visor a pantalla completa: flechas del teclado, botones o deslizar el dedo. */
export default function Lightbox({ photos, name, index, onIndex }: Props) {
  const touch = useRef<number | null>(null)
  const position = index ?? 0
  const photo = photos[position]
  const many = photos.length > 1
  const go = (delta: number) => onIndex((position + delta + photos.length) % photos.length)
  return (
    <Panel
      open={index !== null && !!photo}
      onClose={() => onIndex(null)}
      label={`Fotos de ${name}`}
      side="full"
      className="sobre-oscuro bg-tinta text-white"
      onKeyDown={(event) => {
        if (many && event.key === 'ArrowRight') go(1)
        if (many && event.key === 'ArrowLeft') go(-1)
      }}
    >
      <div className="flex items-center justify-between px-5 pt-3 sm:px-8">
        <p className="rotulo text-white/70" role="status">
          {position + 1} / {photos.length}
        </p>
        <button type="button" aria-label="Cerrar" className={`${CONTROL} -mr-3`} onClick={() => onIndex(null)}>
          <X aria-hidden="true" className="size-6" strokeWidth={1.25} />
        </button>
      </div>
      <div
        className="relative min-h-0 grow"
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 ? e.touches[0]!.clientX : null
        }}
        onTouchEnd={(e) => {
          if (touch.current === null || !many) return
          const dx = e.changedTouches[0]!.clientX - touch.current
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
        }}
      >
        <AnimatePresence initial={false}>
          {photo && (
            <m.img
              key={photo.id}
              src={uploadUrl(photo.archivo, 1600)}
              alt={`${name}, foto ampliada ${position + 1} de ${photos.length}`}
              className="absolute inset-0 size-full object-contain p-2 sm:px-20"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
            />
          )}
        </AnimatePresence>
      </div>
      {many && (
        <div className="flex justify-center gap-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" aria-label="Foto anterior" className={CONTROL} onClick={() => go(-1)}>
            <ArrowLeft aria-hidden="true" className="size-6" strokeWidth={1.25} />
          </button>
          <button type="button" aria-label="Foto siguiente" className={CONTROL} onClick={() => go(1)}>
            <ArrowRight aria-hidden="true" className="size-6" strokeWidth={1.25} />
          </button>
        </div>
      )}
    </Panel>
  )
}
