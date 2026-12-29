import { useState } from 'react'
import { Link } from 'react-router'
import { uploadUrl } from '../lib/media'
import type { Service } from '../lib/types'

/** Índice numerado sobre negro; la foto lateral sigue al servicio señalado. */
export default function ServiceIndex({ services }: { services: Service[] }) {
  const [active, setActive] = useState(0)
  const pictures = services.some((service) => service.imagen)
  return (
    <div className={`grid gap-x-20 ${pictures ? 'lg:grid-cols-[7fr_5fr]' : ''}`}>
      <ol className="border-t border-white/15">
        {services.map((service, i) => (
          <li key={service.id} className="border-b border-white/15" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)}>
            <Link to="/servicios" className="group grid grid-cols-[2.5rem_1fr] items-baseline py-7 sm:grid-cols-[5rem_1fr] lg:py-9">
              <span className="rotulo text-oro">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <span
                  className={`titular block text-[clamp(2rem,3.6vw,3.5rem)] transition duration-500 ease-suave lg:group-hover:translate-x-3 ${
                    i === active ? '' : 'lg:opacity-60'
                  }`}
                >
                  {service.nombre}
                </span>
                {service.descripcion && <span className="mt-3 block max-w-xl text-white/70">{service.descripcion}</span>}
                {service.imagen && (
                  <img
                    src={uploadUrl(service.imagen, 800)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="mt-5 aspect-4/5 w-full object-cover sm:max-w-md lg:hidden"
                  />
                )}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {pictures && (
        <div aria-hidden="true" className="relative aspect-4/5 self-center overflow-hidden max-lg:hidden">
          {services.map(
            (service, i) =>
              service.imagen && (
                <img
                  key={service.id}
                  src={uploadUrl(service.imagen, 1200)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={`absolute inset-0 size-full object-cover transition duration-700 ease-suave ${
                    i === active ? '' : 'scale-[1.04] opacity-0'
                  }`}
                />
              ),
          )}
        </div>
      )}
    </div>
  )
}
