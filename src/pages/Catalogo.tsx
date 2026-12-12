import { useSearchParams } from 'react-router'
import { useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import TalentGrid from '../components/TalentCard'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

const CHIP = 'btn border-borde text-sm aria-pressed:border-cobalto aria-pressed:bg-cobalto aria-pressed:text-white'

export default function Catalogo() {
  const talents = useResource<Talent[]>('talent.php')
  const categories = useResource<Category[]>('categories.php')
  const [params, setParams] = useSearchParams()
  useTitle('Catálogo')

  const wanted = params.get('categoria')
  const selected = categories.data?.find((c) => c.slug === wanted) ?? null
  // Con ?categoria= se espera a las categorías para no enseñar antes a todos.
  const loading = talents.loading || (!!wanted && categories.loading)
  const shown = (talents.data ?? []).filter((t) => !selected || t.categoria_id === selected.id)
  const select = (slug?: string) => setParams(slug ? { categoria: slug } : {}, { replace: true })

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">
      <h1 className="titular text-4xl sm:text-6xl">Catálogo</h1>

      {categories.data && categories.data.length > 0 && (
        <div role="group" aria-label="Filtrar por categoría" className="mt-6 flex flex-wrap gap-2">
          <button type="button" className={CHIP} aria-pressed={!selected} onClick={() => select()}>
            Todos
          </button>
          {categories.data.map((category) => (
            <button
              key={category.id}
              type="button"
              className={CHIP}
              aria-pressed={selected?.id === category.id}
              onClick={() => select(category.slug)}
            >
              {category.nombre}
            </button>
          ))}
        </div>
      )}

      {categories.error && (
        <ErrorState message={`No pudimos cargar las categorías. ${categories.error.message}`} onRetry={categories.reload} />
      )}

      <div className="mt-6">
        {/* Siempre presente: así el recuento se anuncia al cambiar. */}
        <p role="status" className="mb-4 text-grafito">
          {!talents.error && !loading && (shown.length === 1 ? '1 perfil' : `${shown.length} perfiles`)}
        </p>
        {talents.error ? (
          <ErrorState message={talents.error.message} onRetry={talents.reload} />
        ) : loading ? (
          <Loading>Cargando perfiles…</Loading>
        ) : shown.length > 0 ? (
          <TalentGrid talents={shown} />
        ) : (
          <p className="bg-fondo p-6">
            {selected
              ? 'No hay perfiles en esta categoría por ahora. Elige otra o escríbenos.'
              : 'Todavía no hay perfiles publicados. Escríbenos y te enviamos opciones.'}
          </p>
        )}
      </div>
    </div>
  )
}
