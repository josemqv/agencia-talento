import ServiceList from '../components/ServiceList'
import { useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import type { Service } from '../lib/types'
import { useResource } from '../lib/useResource'

export default function Servicios() {
  const services = useResource<Service[]>('services.php')
  useTitle('Servicios')

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-8">
      <h1 className="titular mb-10 text-4xl sm:text-6xl">Servicios</h1>
      {services.error ? (
        <ErrorState message={services.error.message} onRetry={services.reload} />
      ) : !services.data ? (
        <Loading>Cargando servicios…</Loading>
      ) : services.data.length === 0 ? (
        <p className="bg-fondo p-6">Todavía no hay servicios publicados. Escríbenos y cuéntanos qué necesitas.</p>
      ) : (
        <ServiceList services={services.data} />
      )}
    </div>
  )
}
