import { SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { usePageSeo } from '../components/site'
import { ErrorState } from '../components/States'
import TalentGrid from '../components/TalentCard'
import { especialidadesDe, filtrar, idiomasDe, opciones } from '../lib/filtros'
import { metros } from '../lib/texto'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

const ALTURAS = [160, 165, 170, 175, 180, 185]
const FILTROS = ['buscar', 'genero', 'provincia', 'idioma', 'especialidad', 'estatura'] as const

const PILL =
  'rotulo min-h-11 shrink-0 rounded-full border border-transparent px-4 text-piedra transition hover:text-tinta aria-pressed:border-tinta aria-pressed:text-tinta'

export default function Catalogo() {
  const talents = useResource<Talent[]>('talent.php')
  const categories = useResource<Category[]>('categories.php')
  const [params, setParams] = useSearchParams()
  // En el móvil los desplegables se abren con un botón; en escritorio siempre se ven.
  const [open, setOpen] = useState(false)
  usePageSeo('/catalogo')

  const wanted = params.get('categoria')
  const selected = categories.data?.find((c) => c.slug === wanted) ?? null
  // Con ?categoria= se espera a las categorías para no enseñar antes a todos.
  const loading = talents.loading || (!!wanted && categories.loading)
  const text = (key: string) => params.get(key) ?? ''
  const filtros = {
    buscar: text('buscar'),
    genero: text('genero'),
    provincia: text('provincia'),
    idioma: text('idioma'),
    especialidad: text('especialidad'),
    estatura: Number(params.get('estatura')) || 0,
  }
  const all = talents.data ?? []
  const shown = filtrar(
    all.filter((t) => !selected || t.categoria_id === selected.id),
    filtros,
  )
  const set = (changes: Record<string, string>) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace: true },
    )
  const active = FILTROS.filter((key) => filtros[key]).length
  const listas = [
    { key: 'genero', label: 'Género', values: opciones(all.map((t) => t.genero)) },
    { key: 'provincia', label: 'Provincia', values: opciones(all.map((t) => t.provincia)) },
    { key: 'idioma', label: 'Idioma', values: opciones(all.flatMap(idiomasDe)) },
    { key: 'especialidad', label: 'Especialidad', values: opciones(all.flatMap(especialidadesDe)) },
  ].filter((list) => list.values.length > 0)

  return (
    <div className="marco py-12 lg:py-20">
      <h1 className="titular text-[clamp(3rem,7vw,6.5rem)]">Catálogo</h1>

      <div className="mt-8 border-y border-linea lg:mt-12">
        {categories.data && categories.data.length > 0 && (
          <div role="group" aria-label="Filtrar por categoría" className="flex gap-1 overflow-x-auto border-b border-linea py-2">
            <button type="button" className={PILL} aria-pressed={!selected} onClick={() => set({ categoria: '' })}>
              Todos
            </button>
            {categories.data.map((category) => (
              <button
                key={category.id}
                type="button"
                className={PILL}
                aria-pressed={selected?.id === category.id}
                onClick={() => set({ categoria: category.slug })}
              >
                {category.nombre}
              </button>
            ))}
          </div>
        )}
        {all.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="filtros"
              className="rotulo flex min-h-12 w-full items-center gap-2 md:hidden"
              onClick={() => setOpen(!open)}
            >
              <SlidersHorizontal aria-hidden="true" className="size-4" strokeWidth={1.5} />
              Filtros{active > 0 && ` (${active})`}
            </button>
            <div
              id="filtros"
              role="search"
              aria-label="Filtrar perfiles"
              className={`grid grid-cols-2 gap-x-6 gap-y-4 pt-4 pb-3 md:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none ${
                open ? '' : 'max-md:hidden'
              }`}
            >
              <label className="max-md:col-span-2">
                <span className="rotulo text-piedra">Buscar</span>
                <input
                  type="search"
                  placeholder="Nombre o código"
                  className="campo border-none"
                  value={filtros.buscar}
                  onChange={(e) => set({ buscar: e.target.value })}
                />
              </label>
              {listas.map(({ key, label, values }) => (
                <label key={key} className="min-w-0">
                  <span className="rotulo text-piedra">{label}</span>
                  <select className="campo border-none" value={text(key)} onChange={(e) => set({ [key]: e.target.value })}>
                    <option value="">Todos</option>
                    {values.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="min-w-0">
                <span className="rotulo text-piedra">Estatura</span>
                <select className="campo border-none" value={filtros.estatura || ''} onChange={(e) => set({ estatura: e.target.value })}>
                  <option value="">Cualquiera</option>
                  {ALTURAS.map((cm) => (
                    <option key={cm} value={cm}>
                      Desde {metros(cm)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
      </div>

      <div className="mt-2 flex min-h-11 items-center justify-between gap-4">
        {/* Siempre presente: así el recuento se anuncia al cambiar. */}
        <p role="status" className="text-[0.8125rem] text-piedra">
          {!talents.error && !loading && (shown.length === 1 ? '1 perfil' : `${shown.length} perfiles`)}
        </p>
        {active > 0 && (
          <button type="button" className="enlace" onClick={() => set(Object.fromEntries(FILTROS.map((key) => [key, ''])))}>
            Limpiar filtros
          </button>
        )}
      </div>
      {categories.error && (
        <ErrorState message={`No pudimos cargar las categorías. ${categories.error.message}`} onRetry={categories.reload} />
      )}

      <div className="mt-6 lg:mt-8">
        {talents.error ? (
          <ErrorState message={talents.error.message} onRetry={talents.reload} />
        ) : loading ? (
          <p className="text-piedra">Cargando perfiles…</p>
        ) : shown.length > 0 ? (
          <TalentGrid talents={shown} />
        ) : (
          <p className="py-10 font-serif text-2xl text-piedra">
            {active > 0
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
