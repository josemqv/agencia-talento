import { Link } from 'react-router'
import { soloDigitos, whatsappUrl } from '../lib/contact'
import { useFavoritos } from '../lib/favoritos'
import { useSite } from './site'

/** Cotizar siempre a mano en el celular: barra fija al pie. */
export default function MobileBar({ mensaje }: { mensaje: string }) {
  const { settings } = useSite()
  const { ids } = useFavoritos()
  const whatsapp = settings ? soloDigitos(settings.whatsapp) : ''
  if (!whatsapp && ids.length === 0) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-borde bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-black md:hidden">
      {ids.length > 0 && (
        <Link to="/seleccion" className="btn btn-cobalto grow">
          Enviar favoritos ({ids.length})
        </Link>
      )}
      {whatsapp && (
        <a className="btn btn-whats grow" href={whatsappUrl(whatsapp, mensaje)} target="_blank" rel="noopener noreferrer">
          Escribir por WhatsApp
        </a>
      )}
    </div>
  )
}
