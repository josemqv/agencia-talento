import { Check, Plus } from 'lucide-react'
import { toggleCode, useCasting } from '../lib/casting'
import type { Talent } from '../lib/types'

/** Añade o quita a la persona del casting. */
export default function CastingButton({ talent, className = '' }: { talent: Talent; className?: string }) {
  const active = useCasting().includes(talent.codigo)
  const text = active ? 'En tu casting' : 'Añadir al casting'
  const Icon = active ? Check : Plus
  return (
    <button
      type="button"
      aria-label={`${active ? 'Quitar del' : 'Añadir al'} casting: ${talent.nombre}`}
      onClick={() => toggleCode(talent.codigo)}
      className={className}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.5} />
      {text}
    </button>
  )
}
