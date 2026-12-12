import { Link } from 'react-router'
import QuoteButtons from '../components/QuoteButtons'
import { useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import TalentGrid from '../components/TalentCard'
import { useFavoritos } from '../lib/favoritos'
import type { Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

export default function Seleccion() {
  const talents = useResource<Talent[]>('talent.php')
  const { ids, clear } = useFavoritos()
  useTitle('Mis favoritos')

  // Los perfiles que ya no están publicados no aparecen ni se envían.
  const chosen = (talents.data ?? []).filter((t) => ids.includes(t.id))
  const lines = chosen.map((t) => `- ${t.nombre} (código ${t.codigo}): ${window.location.origin}/modelo/${t.slug}`)

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">
      <h1 className="titular text-4xl sm:text-6xl">Mis favoritos</h1>
      {talents.error ? (
        <ErrorState message={talents.error.message} onRetry={talents.reload} />
      ) : talents.loading ? (
        <Loading>Cargando perfiles…</Loading>
      ) : chosen.length === 0 ? (
        <div className="mt-6">
          <p>Todavía no has elegido perfiles. Toca el corazón en los que te interesen.</p>
          <Link to="/catalogo" className="btn btn-cobalto mt-4">
            Ver el catálogo
          </Link>
        </div>
      ) : (
        <>
          <p role="status" className="mt-4 text-grafito">
            {chosen.length === 1 ? '1 perfil elegido' : `${chosen.length} perfiles elegidos`}
          </p>
          <QuoteButtons
            className="mt-4"
            asunto={`Cotización de ${chosen.length} perfiles`}
            mensaje={`Hola, quiero cotizar estos perfiles:\n${lines.join('\n')}`}
          />
          <button type="button" className="enlace mt-2 min-h-11" onClick={clear}>
            Vaciar la lista
          </button>
          <div className="mt-6">
            <TalentGrid talents={chosen} />
          </div>
        </>
      )}
    </div>
  )
}
