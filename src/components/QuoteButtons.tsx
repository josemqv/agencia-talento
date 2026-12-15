import { mailtoUrl, soloDigitos, whatsappUrl } from '../lib/contact'
import { useSite } from './site'

interface Props {
  asunto: string
  mensaje: string
  /** 'botones' (por defecto) o 'enlaces', más discretos. */
  estilo?: 'botones' | 'enlaces'
  /** Verbo de los botones: "Cotizar por WhatsApp", "Enviar por WhatsApp". */
  verbo?: string
  className?: string
}

/** Escribir a la agencia. Cada botón solo aparece si su dato está configurado. */
export default function QuoteButtons({ asunto, mensaje, estilo = 'botones', verbo = 'Cotizar', className = '' }: Props) {
  const { settings, error, reload } = useSite()
  const whatsapp = settings && soloDigitos(settings.whatsapp)
  const correo = settings?.correo.trim()
  if (error) {
    return (
      <div className={className}>
        <p>No pudimos cargar los botones para cotizar.</p>
        <button type="button" className="boton mt-3" onClick={reload}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!whatsapp && !correo) return null

  const links = estilo === 'enlaces'
  return (
    <div className={`flex flex-wrap ${links ? 'gap-x-8' : 'gap-3'} ${className}`}>
      {whatsapp && (
        <a
          className={links ? 'enlace' : 'boton boton-lleno grow'}
          href={whatsappUrl(whatsapp, mensaje)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {verbo} por WhatsApp
        </a>
      )}
      {correo && (
        <a className={links ? 'enlace' : 'boton grow'} href={mailtoUrl(correo, asunto, mensaje)}>
          {verbo} por correo
        </a>
      )}
    </div>
  )
}
