// Secciones que comparten la portada y la página de la agencia.
import { uploadUrl } from '../lib/media'
import { lista } from '../lib/texto'
import type { Evento, Metrica } from '../lib/types'
import Reveal from './Reveal'

export const TITULO = 'titular text-[clamp(2.5rem,5.5vw,5rem)]'

export function Metricas({ metricas }: { metricas: Metrica[] }) {
  if (metricas.length === 0) return null
  return (
    <dl className="flex flex-wrap gap-x-16 gap-y-8">
      {metricas.map((metric, i) => (
        <div key={i} className="flex flex-col-reverse justify-end">
          <dt className="text-piedra">{metric.etiqueta}</dt>
          <dd className="titular text-5xl">{metric.valor}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Fotos de trabajos en columnas desiguales. */
export function Eventos({ eventos }: { eventos: Evento[] }) {
  const gallery = eventos.filter((event) => event.imagen)
  if (gallery.length === 0) return null
  return (
    <section aria-labelledby="eventos" className="marco py-20 lg:py-32">
      <Reveal>
        <h2 id="eventos" className={TITULO}>
          Eventos <em>realizados</em>
        </h2>
      </Reveal>
      <ul className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:mt-16 lg:grid-cols-12 lg:gap-x-10">
        {gallery.map((event, i) => (
          <li key={event.id} className={['lg:col-span-5', 'lg:col-span-4 lg:mt-24', 'lg:col-span-3 lg:mt-8'][i % 3]}>
            <Reveal delay={(i % 3) * 0.08}>
              <figure>
                <img
                  src={uploadUrl(event.imagen!, 1000)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={`w-full bg-linea object-cover ${i % 3 === 0 ? 'aspect-4/5' : 'aspect-3/4'}`}
                />
                <figcaption className="mt-3">{event.nombre}</figcaption>
              </figure>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Sectores atendidos, en una sola tinta. */
export function Sectores({ sectores }: { sectores: string }) {
  const items = lista(sectores)
  if (items.length === 0) return null
  return (
    <section aria-label="Sectores con los que trabajamos" className="border-y border-linea">
      <ul className="marco flex flex-wrap justify-between gap-x-10 gap-y-3 py-10">
        {items.map((item) => (
          <li key={item} className="font-serif text-2xl text-piedra">
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}
