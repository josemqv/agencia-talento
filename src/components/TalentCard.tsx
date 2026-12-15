import { Link } from 'react-router'
import { useCasting } from '../lib/casting'
import { photosMainFirst, uploadUrl } from '../lib/media'
import { metros } from '../lib/texto'
import type { Talent } from '../lib/types'
import CastingButton from './CastingButton'
import Monograma from './Monograma'
import Reveal from './Reveal'

const PHOTO = 'absolute inset-0 size-full object-cover object-top transition duration-700 ease-out'
// Con cursor, el botón aparece al pasar o al llegar con el teclado; en táctil siempre se ve.
const ON_HOVER =
  '[@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 group-focus-within:translate-y-0! group-focus-within:opacity-100! group-hover:translate-y-0! group-hover:opacity-100!'

/** Foto a sangre; al pasar el cursor, la segunda del book. Debajo, nombre y datos. */
function TalentCard({ talent, eager }: { talent: Talent; eager: boolean }) {
  const [first, second] = photosMainFirst(talent.fotos)
  const chosen = useCasting().includes(talent.codigo)
  return (
    <div className="group relative">
      <Link to={`/modelo/${talent.slug}`} className="block">
        <span className="relative block aspect-3/4 overflow-hidden bg-linea">
          {first ? (
            <img
              src={uploadUrl(first.archivo, 800)}
              alt=""
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className={`${PHOTO} group-hover:scale-[1.03]`}
            />
          ) : (
            <Monograma nombre={talent.nombre} className="size-full" />
          )}
          {/* Solo con cursor: en el móvil ni siquiera se descarga. */}
          {second && (
            <img
              src={uploadUrl(second.archivo, 800)}
              alt=""
              loading="lazy"
              decoding="async"
              className={`${PHOTO} hidden opacity-0 group-hover:scale-[1.03] group-hover:opacity-100 [@media(hover:hover)]:block`}
            />
          )}
        </span>
        <span className="mt-4 flex items-baseline justify-between gap-3">
          <span className="min-w-0 font-medium wrap-break-word">{talent.nombre}</span>
          <span className="rotulo shrink-0 text-piedra max-sm:hidden">{talent.codigo}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-4 text-[0.8125rem] text-piedra">
          <span className="sm:hidden">{talent.codigo}</span>
          {talent.estatura && <span>{metros(talent.estatura)}</span>}
          {talent.ciudad && <span>{talent.ciudad}</span>}
        </span>
      </Link>
      {/* Cubre la foto (3:4) para apoyar el botón en su borde inferior. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-3/4 items-end">
        <CastingButton
          talent={talent}
          className={`rotulo pointer-events-auto flex min-h-11 w-full items-center justify-center gap-2 px-2 transition duration-500 max-sm:tracking-[0.05em] ${
            chosen ? 'bg-tinta text-white' : `bg-papel/90 backdrop-blur-sm hover:bg-tinta hover:text-white ${ON_HOVER}`
          }`}
        />
      </div>
    </div>
  )
}

/** `lookbook`: columnas a distinta altura, para la portada. */
export default function TalentGrid({ talents, lookbook }: { talents: Talent[]; lookbook?: boolean }) {
  return (
    <ul
      className={`grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-6 sm:gap-y-14 ${
        lookbook ? 'lg:grid-cols-3 lg:gap-x-10 lg:gap-y-20' : 'md:grid-cols-3 xl:grid-cols-4'
      }`}
    >
      {talents.map((talent, i) => (
        <li key={talent.id} className={lookbook ? 'lg:nth-[3n+2]:translate-y-20' : ''}>
          <Reveal delay={(i % 3) * 0.08}>
            <TalentCard talent={talent} eager={!lookbook && i < 4} />
          </Reveal>
        </li>
      ))}
    </ul>
  )
}
