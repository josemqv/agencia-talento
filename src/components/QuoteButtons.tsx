import { mailtoUrl, soloDigitos, whatsappUrl } from '../lib/contact'
import { useSite } from './site'

interface Props {
  asunto: string
  mensaje: string
  className?: string
}

/** Cotizar con la agencia. Cada botón solo aparece si su dato está configurado. */
export default function QuoteButtons({ asunto, mensaje, className = '' }: Props) {
  const { settings, error, reload } = useSite()
  const whatsapp = settings && soloDigitos(settings.whatsapp)
  const correo = settings?.correo.trim()
  if (error) {
    return (
      <div className={className}>
        <p>No pudimos cargar los botones para cotizar.</p>
        <button type="button" className="btn btn-linea mt-2" onClick={reload}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!whatsapp && !correo) return null

  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {whatsapp && (
        <a className="btn btn-whats grow sm:grow-0" href={whatsappUrl(whatsapp, mensaje)} target="_blank" rel="noopener noreferrer">
          Cotizar por WhatsApp
        </a>
      )}
      {correo && (
        <a className="btn btn-linea grow sm:grow-0" href={mailtoUrl(correo, asunto, mensaje)}>
          Cotizar por correo
        </a>
      )}
    </div>
  )
}
