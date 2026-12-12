import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import FavoriteButton from '../components/FavoriteButton'
import MobileBar from '../components/MobileBar'
import QuoteButtons from '../components/QuoteButtons'
import Silhouette from '../components/Silhouette'
import { useSite, useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import { photosMainFirst, uploadUrl } from '../lib/media'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

function Gallery({ talent }: { talent: Talent }) {
  const [index, setIndex] = useState(0)
  const photos = photosMainFirst(talent.fotos)
  const touch = useRef(0)
  if (photos.length === 0) return <Silhouette className="aspect-3/4 w-full" />
  const position = Math.min(index, photos.length - 1)

  const go = (delta: number) => setIndex((position + delta + photos.length) % photos.length)
  const ARROW = 'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-2xl text-noche shadow-md'
  return (
    <div>
      <div
        className="relative"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current
          if (photos.length > 1 && Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
        }}
      >
        <img
          src={uploadUrl(photos[position].archivo)}
          alt={`${talent.nombre}, foto ${position + 1} de ${photos.length}`}
          className="aspect-3/4 w-full bg-fondo object-cover"
        />
        {photos.length > 1 && (
          <>
            <button type="button" aria-label="Foto anterior" className={`${ARROW} left-2`} onClick={() => go(-1)}>
              ‹
            </button>
            <button type="button" aria-label="Foto siguiente" className={`${ARROW} right-2`} onClick={() => go(1)}>
              ›
            </button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <ul className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button"
                aria-label={`Ver foto ${i + 1} de ${photos.length}`}
                aria-pressed={i === position}
                onClick={() => setIndex(i)}
                className="block w-full border-4 border-transparent aria-pressed:border-cobalto"
              >
                <img src={uploadUrl(photo.archivo)} alt="" loading="lazy" className="aspect-3/4 w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Unavailable() {
  useTitle('Perfil no disponible')
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
      <h1 className="titular text-3xl sm:text-5xl">Este perfil no está disponible</h1>
      <p className="mt-4 max-w-prose">Puede que ya no esté publicado o que el enlace tenga un error.</p>
      <Link to="/catalogo" className="btn btn-cobalto mt-6">
        Ver el catálogo
      </Link>
    </div>
  )
}

function Ficha({ talent }: { talent: Talent }) {
  const { settings } = useSite()
  const categories = useResource<Category[]>('categories.php')
  useTitle(talent.nombre)

  const category = categories.data?.find((c) => c.id === talent.categoria_id)?.nombre
  const facts = [
    ['Estatura', talent.estatura ? `${talent.estatura} cm` : ''],
    ['Ciudad', talent.ciudad],
    ['Provincia', talent.provincia],
    ['Idiomas', talent.idiomas],
    ['Medidas', talent.medidas],
    ['Categoría', category],
    ['Código', talent.codigo],
    ['Tarifa', settings?.mostrar_tarifas ? talent.tarifa : ''],
  ].filter(([, value]) => value)
  const url = `${window.location.origin}/modelo/${talent.slug}`

  return (
    <article className="mx-auto max-w-6xl px-4 pt-2 sm:px-8">
      <Link to="/catalogo" className="enlace inline-flex min-h-11 items-center">
        Volver al catálogo
      </Link>
      <div className="mt-2 grid items-start gap-8 md:grid-cols-2 lg:gap-14">
        <Gallery talent={talent} />
        <div className="md:sticky md:top-6">
          <div className="flex items-start justify-between gap-4">
            <h1 className="titular text-4xl sm:text-6xl">{talent.nombre}</h1>
            <FavoriteButton talent={talent} className="shrink-0 border border-borde" />
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 border-t-4 border-cobalto">
            {facts.map(([label, value]) => (
              <div key={label} className="border-b border-borde py-3">
                <dt className="text-sm text-grafito">{label}</dt>
                <dd className="nombre text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          <QuoteButtons
            className="mt-6"
            asunto={`Cotización: ${talent.nombre} (${talent.codigo})`}
            mensaje={`Hola, quiero cotizar a ${talent.nombre} (código ${talent.codigo}).\n${url}`}
          />
          {talent.descripcion && <p className="mt-8 max-w-prose whitespace-pre-line">{talent.descripcion}</p>}
        </div>
      </div>
      <MobileBar mensaje={`Hola, quiero cotizar a ${talent.nombre} (código ${talent.codigo}).\n${url}`} />
    </article>
  )
}

export default function Perfil() {
  const { slug = '' } = useParams()
  const talent = useResource<Talent>(`talent.php?slug=${encodeURIComponent(slug)}`)

  if (talent.error?.status === 404) return <Unavailable />
  if (talent.error) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <ErrorState message={talent.error.message} onRetry={talent.reload} />
      </div>
    )
  }
  if (!talent.data) return <Loading>Cargando perfil…</Loading>
  return <Ficha key={talent.data.id} talent={talent.data} />
}
