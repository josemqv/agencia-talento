import { Download } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import CastingButton from '../components/CastingButton'
import CompCard, { printCompCard } from '../components/CompCard'
import Lightbox from '../components/Lightbox'
import Monograma from '../components/Monograma'
import QuoteButtons from '../components/QuoteButtons'
import { useSeo, useSite } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import { photosMainFirst, uploadUrl } from '../lib/media'
import { resumen } from '../lib/seo'
import { metros } from '../lib/texto'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

/** En el móvil, carrete horizontal; en escritorio, columna con fotos a distinto ancho. */
function Gallery({ talent }: { talent: Talent }) {
  const [open, setOpen] = useState<number | null>(null)
  const photos = photosMainFirst(talent.fotos)
  if (photos.length === 0) return <Monograma nombre={talent.nombre} className="aspect-3/4 w-full" />
  return (
    <>
      <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto lg:grid lg:snap-none lg:grid-cols-2 lg:gap-6 lg:overflow-visible">
        {photos.map((photo, i) => {
          // Grande, dos pequeñas, grande... y la última grande si quedaría sola.
          const wide = i % 3 === 0 || (i % 3 === 1 && i === photos.length - 1)
          return (
            <li
              key={photo.id}
              className={`shrink-0 snap-start ${photos.length > 1 ? 'max-lg:w-[86%] max-lg:max-w-md' : 'max-lg:w-full'} ${wide ? 'lg:col-span-2' : ''}`}
            >
              <button
                type="button"
                aria-label={`Ampliar foto ${i + 1} de ${photos.length}`}
                className="group block w-full cursor-zoom-in overflow-hidden bg-linea"
                onClick={() => setOpen(i)}
              >
                <img
                  src={uploadUrl(photo.archivo, 1200)}
                  alt={`${talent.nombre}, foto ${i + 1} de ${photos.length}`}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="aspect-3/4 w-full object-cover object-top transition duration-700 ease-out group-hover:scale-[1.02]"
                />
              </button>
            </li>
          )
        })}
      </ul>
      <Lightbox photos={photos} name={talent.nombre} index={open} onIndex={setOpen} />
    </>
  )
}

function Unavailable() {
  useSeo({ title: 'Perfil no disponible' })
  return (
    <div className="marco py-24 lg:py-40">
      <h1 className="titular text-[clamp(2.5rem,5vw,4.5rem)]">Este perfil no está disponible</h1>
      <p className="mt-5 max-w-prose text-piedra">Puede que ya no esté publicado o que el enlace tenga un error.</p>
      <Link to="/catalogo" className="boton mt-10">
        Ver el catálogo
      </Link>
    </div>
  )
}

function Ficha({ talent }: { talent: Talent }) {
  const { settings } = useSite()
  const categories = useResource<Category[]>('categories.php')
  useSeo({
    title: talent.nombre,
    description: resumen(talent.descripcion) || `Perfil de ${talent.nombre}${talent.ciudad && ` en ${talent.ciudad}`}.`,
    path: `/modelo/${talent.slug}`,
    image: photosMainFirst(talent.fotos)[0]?.archivo,
    type: 'profile',
  })

  const category = categories.data?.find((c) => c.id === talent.categoria_id)?.nombre
  const place = [talent.ciudad, talent.provincia !== talent.ciudad ? talent.provincia : ''].filter(Boolean).join(', ')
  const conValor = (rows: [string, string][]) => rows.filter(([, value]) => value)
  const measures = conValor([
    ['Estatura', talent.estatura ? metros(talent.estatura) : ''],
    ['Talla', talent.talla],
    ['Medidas', talent.medidas],
    ['Calzado', talent.calzado],
    ['Ojos', talent.ojos],
    ['Cabello', talent.cabello],
    ['Idiomas', talent.idiomas],
    ['Ciudad', place],
  ])
  const extra = conValor([
    ['Viajes', talent.viaja ? 'Disponible para viajar' : ''],
    ['Especialidades', talent.especialidades],
    ['Tarifa', settings?.mostrar_tarifas ? (talent.tarifa ?? '') : ''],
  ])
  const url = `${window.location.origin}/modelo/${talent.slug}`

  return (
    <>
      <article className="marco grid gap-8 pt-5 pb-20 lg:grid-cols-12 lg:gap-x-16 lg:pt-12 lg:pb-32">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <p className="rotulo flex gap-5 text-piedra">
              {category && <span>{category}</span>}
              <span>{talent.codigo}</span>
            </p>
            <h1 className="titular mt-3 text-[clamp(3.25rem,6.2vw,6rem)]">{talent.nombre}</h1>
            <dl className="mt-8 border-t border-linea">
              {[...measures, ...extra].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[8.5rem_1fr] items-baseline border-b border-linea py-2.5">
                  <dt className="rotulo text-piedra">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              <CastingButton talent={talent} className="boton boton-lleno grow" />
              <button type="button" className="boton grow" onClick={() => void printCompCard(talent)}>
                <Download aria-hidden="true" className="size-4" strokeWidth={1.5} />
                Descargar comp card (PDF)
              </button>
            </div>
            <QuoteButtons
              estilo="enlaces"
              className="mt-3"
              asunto={`Cotización: ${talent.nombre} (${talent.codigo})`}
              mensaje={`Hola, quiero cotizar a ${talent.nombre} (código ${talent.codigo}).\n${url}`}
            />
            {talent.descripcion && <p className="mt-8 max-w-prose whitespace-pre-line">{talent.descripcion}</p>}
            {talent.experiencia && (
              <section className="mt-6 max-w-prose">
                <h2 className="rotulo text-piedra">Experiencia</h2>
                <p className="mt-1 whitespace-pre-line">{talent.experiencia}</p>
              </section>
            )}
            <Link to="/catalogo" className="enlace mt-6 text-piedra">
              Volver al catálogo
            </Link>
          </div>
        </div>
        <div className="min-w-0 max-lg:order-first lg:col-span-7">
          <Gallery talent={talent} />
        </div>
      </article>
      <CompCard talent={talent} facts={measures} category={category} />
    </>
  )
}

export default function Perfil() {
  const { slug = '' } = useParams()
  const talent = useResource<Talent>(`talent.php?slug=${encodeURIComponent(slug)}`)

  if (talent.error?.status === 404) return <Unavailable />
  if (talent.error) {
    return (
      <div className="marco">
        <ErrorState message={talent.error.message} onRetry={talent.reload} />
      </div>
    )
  }
  if (!talent.data) return <Loading>Cargando perfil…</Loading>
  return <Ficha key={talent.data.id} talent={talent.data} />
}
