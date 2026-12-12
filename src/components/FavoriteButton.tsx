import { useFavoritos } from '../lib/favoritos'
import type { Talent } from '../lib/types'

export default function FavoriteButton({ talent, className = '' }: { talent: Talent; className?: string }) {
  const { has, toggle } = useFavoritos()
  const active = has(talent.id)
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`Favorito: ${talent.nombre}`}
      onClick={() => toggle(talent.id)}
      className={`grid size-11 place-items-center rounded-full bg-white text-cobalto shadow-md ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
        <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20Z" />
      </svg>
    </button>
  )
}
