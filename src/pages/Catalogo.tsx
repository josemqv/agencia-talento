import { useSearchParams } from 'react-router'
import { useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import TalentGrid from '../components/TalentCard'
import { filtrar, idiomasDe, opciones } from '../lib/filtros'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

const ALTURAS = [160, 165, 170, 175, 180]
const CAMPO = 'min-h-11 w-full rounded-lg border-2 border-borde bg-white px-3'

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
  const filtros = {
    buscar: params.get('buscar') ?? '',
    provincia: params.get('provincia') ?? '',
    idioma: params.get('idioma') ?? '',
    estatura: Number(params.get('estatura')) || 0,
  }
  const all = talents.data ?? []
  const shown = filtrar(
    all.filter((t) => !selected || t.categoria_id === selected.id),
    filtros,
  )
  const set = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  const select = (slug?: string) => set('categoria', slug ?? '')
  const filtering = !!(filtros.buscar || filtros.provincia || filtros.idioma || filtros.estatura)
  const listas = [
    { key: 'provincia', label: 'Provincia', value: filtros.provincia, values: opciones(all.map((t) => t.provincia)) },
    { key: 'idioma', label: 'Idioma', value: filtros.idioma, values: opciones(all.flatMap(idiomasDe)) },
  ]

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

      {all.length > 0 && (
        <div role="search" aria-label="Filtrar perfiles" className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="col-span-2 text-sm font-semibold md:col-span-1">
            Buscar por nombre
            <input type="search" className={CAMPO} value={filtros.buscar} onChange={(e) => set('buscar', e.target.value)} />
          </label>
          {listas
            .filter((list) => list.values.length > 0)
            .map((list) => (
              <label key={list.key} className="text-sm font-semibold">
                {list.label}
                <select className={CAMPO} value={list.value} onChange={(e) => set(list.key, e.target.value)}>
                  <option value="">Todos</option>
                  {list.values.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            ))}
          <label className="text-sm font-semibold">
            Estatura mínima
            <select className={CAMPO} value={filtros.estatura || ''} onChange={(e) => set('estatura', e.target.value)}>
              <option value="">Cualquiera</option>
              {ALTURAS.map((cm) => (
                <option key={cm} value={cm}>
                  {cm} cm
                </option>
              ))}
            </select>
          </label>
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
            {filtering
              ? 'Ningún perfil coincide con los filtros. Quita alguno o escríbenos.'
              : selected
              ? 'No hay perfiles en esta categoría por ahora. Elige otra o escríbenos.'
              : 'Todavía no hay perfiles publicados. Escríbenos y te enviamos opciones.'}
          </p>
        )}
      </div>
    </div>
  )
}
