import { uploadUrl } from '../lib/media'
import type { Service } from '../lib/types'
import QuoteButtons from './QuoteButtons'
import Reveal from './Reveal'
import { useSite } from './site'

/** Servicios completos, con la foto alternando de lado. */
export default function ServiceList({ services }: { services: Service[] }) {
  const { settings } = useSite()
  return (
    <div className="grid gap-20 lg:gap-32">
      {services.map((service, i) => (
        <article key={service.id} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-16">
          {service.imagen && (
            <Reveal className={`lg:col-span-6 ${i % 2 ? 'lg:order-last lg:col-start-7' : ''}`}>
              <img
                src={uploadUrl(service.imagen, 1200)}
                alt=""
                loading={i ? 'lazy' : 'eager'}
                decoding="async"
                className="aspect-4/5 w-full bg-linea object-cover"
              />
            </Reveal>
          )}
          <Reveal className={service.imagen ? 'lg:col-span-5' : 'lg:col-span-8'} delay={0.1}>
            <h2 className="titular text-[clamp(2.25rem,4vw,3.75rem)]">{service.nombre}</h2>
            {service.descripcion && <p className="mt-5 max-w-prose whitespace-pre-line text-piedra">{service.descripcion}</p>}
            {service.inclusiones.length > 0 && (
              <ul className="mt-8 border-t border-linea">
                {service.inclusiones.map((item) => (
                  <li key={item} className="border-b border-linea py-3">
                    {item}
                  </li>
                ))}
              </ul>
            )}
            {settings?.mostrar_tarifas && service.tarifa && <p className="mt-6 font-medium">Tarifa: {service.tarifa}</p>}
            <QuoteButtons
              className="mt-8"
              asunto={`Cotización: ${service.nombre}`}
              mensaje={`Hola, quiero cotizar el servicio de ${service.nombre}.`}
            />
          </Reveal>
        </article>
      ))}
    </div>
  )
}
