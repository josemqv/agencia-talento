import ServiceList from '../components/ServiceList'
import { usePageSeo } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import { servicesLd, useJsonLd } from '../lib/seo'
import type { Service } from '../lib/types'
import { useResource } from '../lib/useResource'

export default function Servicios() {
  const services = useResource<Service[]>('services.php')
  usePageSeo('/servicios')
  useJsonLd('servicios', services.data?.length ? servicesLd(services.data) : null)

  return (
    <div className="marco py-14 lg:py-24">
      <h1 className="titular mb-12 text-[clamp(3rem,7vw,6.5rem)] lg:mb-20">
        Servicios para <em>eventos</em>
      </h1>
      {services.error ? (
        <ErrorState message={services.error.message} onRetry={services.reload} />
      ) : !services.data ? (
        <Loading>Cargando servicios…</Loading>
      ) : services.data.length === 0 ? (
        <p className="border-y border-linea py-8">Todavía no hay servicios publicados. Escríbenos y cuéntanos qué necesitas.</p>
      ) : (
        <ServiceList services={services.data} />
      )}
    </div>
  )
}
