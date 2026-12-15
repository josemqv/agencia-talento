import { Link } from 'react-router'
import { useSeo } from '../components/site'

export default function NotFound() {
  useSeo({ title: 'Página no encontrada' })
  return (
    <div className="marco py-24 lg:py-40">
      <h1 className="titular text-[clamp(2.5rem,5vw,4.5rem)]">No encontramos esa página</h1>
      <p className="mt-5 text-piedra">Revisa la dirección o vuelve al inicio.</p>
      <Link to="/" className="boton mt-10">
        Ir al inicio
      </Link>
    </div>
  )
}
