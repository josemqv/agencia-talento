import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { soloDigitos } from '../lib/contact'
import { useFavoritos } from '../lib/favoritos'
import { uploadUrl } from '../lib/media'
import type { Settings } from '../lib/types'
import { useResource } from '../lib/useResource'
import MobileBar from './MobileBar'
import QuoteButtons from './QuoteButtons'
import { DEFAULT_NAME, SiteContext } from './site'

const NAV = [
  { to: '/catalogo', label: 'Catálogo' },
  { to: '/servicios', label: 'Servicios' },
  { to: '/#preguntas', label: 'Preguntas' },
  { to: '#contacto', label: 'Contacto' },
]

const SOCIAL = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'],
] as const

const NAV_LINK = 'flex min-h-11 items-center font-medium hover:underline'
const FOOTER_LINK = 'enlace inline-flex min-h-11 items-center'

export default function SiteLayout() {
  const { data: settings, error, reload } = useResource<Settings>('settings.php')
  const { pathname, hash, key } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const loaded = settings !== null
  const favoritos = useFavoritos().ids.length
  // El perfil pone su propia barra y en favoritos ya están los botones.
  const bar = !pathname.startsWith('/modelo/') && pathname !== '/seleccion'

  // Al cambiar de página: arriba y con el foco en el contenido (lectores de pantalla).
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    document.documentElement.scrollTop = 0
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  // Los anclajes (#contacto, #preguntas) existen cuando llegan los datos. El foco
  // va con la vista: si no, el siguiente Tab volvería al menú.
  const failed = error !== null
  useEffect(() => {
    if (!hash || !(loaded || failed)) return
    const target = document.getElementById(hash.slice(1))
    target?.scrollIntoView?.()
    target?.focus({ preventScroll: true })
  }, [hash, key, loaded, failed])

  const agency = settings?.nombre_agencia || DEFAULT_NAME

  return (
    <SiteContext value={{ settings, error, reload }}>
      <div className="flex min-h-screen flex-col max-md:pb-16">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">
          Saltar al contenido
        </a>
        <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 py-3 sm:px-8">
          <Link to="/" className="nombre flex min-h-11 items-center text-xl">
            {settings?.logo ? <img src={uploadUrl(settings.logo)} alt={agency} className="h-10 w-auto" /> : agency}
          </Link>
          <nav aria-label="Principal">
            <ul className="flex flex-wrap gap-x-5">
              {NAV.filter((item) => item.to !== '/#preguntas' || settings?.faqs.length).map((item) => (
                <li key={item.to}>
                  {item.to.includes('#') ? (
                    <Link to={item.to} className={NAV_LINK}>
                      {item.label}
                    </Link>
                  ) : (
                    <NavLink to={item.to} className={`${NAV_LINK} aria-[current=page]:text-cobalto aria-[current=page]:underline`}>
                      {item.label}
                    </NavLink>
                  )}
                </li>
              ))}
              {favoritos > 0 && (
                <li>
                  <NavLink to="/seleccion" className={`${NAV_LINK} aria-[current=page]:text-cobalto aria-[current=page]:underline`}>
                    Favoritos ({favoritos})
                  </NavLink>
                </li>
              )}
            </ul>
          </nav>
        </header>

        <main id="contenido" ref={main} tabIndex={-1} className="grow">
          <Outlet />
        </main>

        {bar && <MobileBar mensaje="Hola, quiero una cotización." />}

        <footer id="contacto" tabIndex={-1} className="sobre-oscuro mt-20 bg-noche text-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-8 md:grid-cols-2">
            <div>
              <h2 className="titular text-3xl sm:text-4xl">Contacto</h2>
              <p className="mt-3 max-w-prose">Cuéntanos la fecha, la ciudad y el tipo de evento.</p>
              <QuoteButtons className="mt-6" asunto="Cotización" mensaje="Hola, quiero una cotización." />
            </div>
            {settings && (
              <address className="not-italic md:justify-self-end">
                <ul className="grid gap-1">
                  {soloDigitos(settings.telefono) && (
                    <li>
                      <a className={FOOTER_LINK} href={`tel:${settings.telefono.replace(/[^\d+]/g, '')}`}>
                        {settings.telefono}
                      </a>
                    </li>
                  )}
                  {settings.correo && (
                    <li>
                      <a className={`${FOOTER_LINK} break-all`} href={`mailto:${settings.correo}`}>
                        {settings.correo}
                      </a>
                    </li>
                  )}
                  {settings.direccion && <li className="py-2">{settings.direccion}</li>}
                </ul>
                <ul className="mt-3 flex flex-wrap gap-x-5">
                  {SOCIAL.filter(([field]) => /^https?:\/\//i.test(settings[field])).map(([field, label]) => (
                    <li key={field}>
                      <a className={FOOTER_LINK} href={settings[field]} target="_blank" rel="noopener noreferrer">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </address>
            )}
          </div>
        </footer>
      </div>
    </SiteContext>
  )
}
