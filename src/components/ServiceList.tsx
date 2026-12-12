import { uploadUrl } from '../lib/media'
import type { Service } from '../lib/types'
import QuoteButtons from './QuoteButtons'
import { useSite } from './site'

export default function ServiceList({ services, heading: Heading = 'h2' }: { services: Service[]; heading?: 'h2' | 'h3' }) {
  const { settings } = useSite()
  return (
    <div className="grid gap-14">
      {services.map((service) => (
        <article key={service.id} className="grid items-start gap-5 md:grid-cols-12 md:gap-8">
          {service.imagen && (
            <img
              src={uploadUrl(service.imagen)}
              alt=""
              loading="lazy"
              className="aspect-4/3 w-full bg-fondo object-cover md:col-span-5"
            />
          )}
          <div className={service.imagen ? 'md:col-span-7' : 'border-l-8 border-cobalto pl-5 md:col-span-12'}>
            <Heading className="nombre text-2xl sm:text-3xl">{service.nombre}</Heading>
            {service.descripcion && <p className="mt-3 max-w-prose whitespace-pre-line">{service.descripcion}</p>}
            {settings?.mostrar_tarifas && service.tarifa && <p className="mt-3 font-semibold">Tarifa: {service.tarifa}</p>}
            <QuoteButtons
              className="mt-5"
              asunto={`Cotización: ${service.nombre}`}
              mensaje={`Hola, quiero cotizar el servicio de ${service.nombre}.`}
            />
          </div>
        </article>
      ))}
    </div>
  )
}
