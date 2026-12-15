import { Link } from 'react-router'
import { soloDigitos } from '../lib/contact'
import QuoteButtons from './QuoteButtons'
import { useAgency, useSite } from './site'

const SOCIAL = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'],
] as const

const LINKS = [
  ['/catalogo', 'Catálogo'],
  ['/servicios', 'Servicios'],
  ['/agencia', 'Quiénes somos'],
  ['/postulate', '¿Eres modelo o edecán? Postúlate'],
] as const

const LINK = 'inline-flex min-h-11 items-center text-white/75 transition hover:text-white'

export default function Footer() {
  const { settings } = useSite()
  const agency = useAgency()
  return (
    <footer id="contacto" tabIndex={-1} className="sobre-oscuro bg-tinta text-white">
      <div className="marco pt-20 pb-10 lg:pt-32">
        <div className="grid gap-16 lg:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="titular text-[clamp(2.75rem,6vw,5.5rem)]">
              Cuéntanos tu <em>próximo evento</em>
            </h2>
            <p className="mt-6 max-w-md text-white/75">
              Con la fecha, la ciudad y el tipo de evento te enviamos disponibilidad y una propuesta de talento.
            </p>
            <QuoteButtons className="mt-9 max-w-xl" asunto="Cotización" mensaje="Hola, quiero una cotización." />
          </div>
          <div className="grid content-start gap-10 sm:grid-cols-2 lg:gap-12">
            {settings && (
              <address className="not-italic">
                <h3 className="rotulo mb-2 text-oro">Contacto</h3>
                <ul>
                  {soloDigitos(settings.telefono) && (
                    <li>
                      <a className={LINK} href={`tel:${settings.telefono.replace(/[^\d+]/g, '')}`}>
                        {settings.telefono}
                      </a>
                    </li>
                  )}
                  {settings.correo && (
                    <li>
                      <a className={`${LINK} break-all`} href={`mailto:${settings.correo}`}>
                        {settings.correo}
                      </a>
                    </li>
                  )}
                  {settings.direccion && <li className="py-2.5 text-white/75">{settings.direccion}</li>}
                  {SOCIAL.filter(([field]) => /^https?:\/\//i.test(settings[field])).map(([field, label]) => (
                    <li key={field}>
                      <a className={LINK} href={settings[field]} target="_blank" rel="noopener noreferrer">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </address>
            )}
            <div>
              <h3 className="rotulo mb-2 text-oro">La agencia</h3>
              <ul>
                {LINKS.map(([to, label]) => (
                  <li key={to}>
                    <Link to={to} className={LINK}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        {/* Hueco a la derecha para el botón flotante de WhatsApp. */}
        <div className="mt-20 flex flex-wrap items-center justify-between gap-x-8 border-t border-white/15 pt-5 pr-16 text-[0.8125rem] text-white/70">
          <p>
            © {new Date().getFullYear()} {agency}
          </p>
          <ul className="flex gap-8">
            <li>
              <Link to="/privacidad" className={LINK}>
                Privacidad
              </Link>
            </li>
            <li>
              <Link to="/terminos" className={LINK}>
                Términos
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  )
}
