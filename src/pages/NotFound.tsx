import { Link } from 'react-router'
import { useTitle } from '../components/site'

export default function NotFound() {
  useTitle('Página no encontrada')
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
      <h1 className="titular text-3xl sm:text-5xl">No encontramos esa página</h1>
      <p className="mt-4">Revisa la dirección o vuelve al inicio.</p>
      <Link to="/" className="btn btn-cobalto mt-6">
        Ir al inicio
      </Link>
    </div>
  )
}
