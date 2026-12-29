import { domAnimation, LazyMotion, m, MotionConfig } from 'framer-motion'
import { Menu, UsersRound, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useAnalitica } from '../lib/analitica'
import { addCodes, parseCodes, useCasting } from '../lib/casting'
import { soloDigitos, whatsappUrl } from '../lib/contact'
import { colocarMientrasCarga, recordarAltura, volverAAltura } from '../lib/desplazamiento'
import { agencyLd, useJsonLd } from '../lib/seo'
import type { Settings } from '../lib/types'
import { useResource } from '../lib/useResource'
import Casting from './Casting'
import Footer from './Footer'
import Logo from './Logo'
import Panel from './Panel'
import { SUAVE } from './Reveal'
import { DEFAULT_NAME, SiteContext } from './site'

const NAV = [
  { to: '/catalogo', label: 'Catálogo' },
  { to: '/servicios', label: 'Servicios' },
  { to: '/agencia', label: 'Agencia' },
  { to: '/#preguntas', label: 'FAQ' },
]

const NAV_LINK =
  'rotulo relative flex min-h-11 items-center after:absolute after:inset-x-0 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-oro after:transition-transform after:duration-500 after:ease-suave hover:after:scale-x-100 aria-[current=page]:after:scale-x-100'

/** El globo de WhatsApp: lucide no incluye marcas. */
const WhatsAppIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
    <path d="M3.5 20.5 4.7 16A8.7 8.7 0 1 1 8 19.3Z" />
    <path
      fill="currentColor"
      stroke="none"
      d="M9.3 7.6c.3 0 .5.1.6.4l.7 1.6c.1.2 0 .4-.1.6l-.6.8c.6 1.2 1.6 2.2 2.9 2.8l.8-.8c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.4.6 0 1.2-1.1 2-2.2 1.9-3.3-.4-6.1-3.2-6.5-6.4-.1-1.2.7-2.2 1.8-2.2Z"
    />
  </svg>
)

export default function SiteLayout() {
  const { data: settings, error, reload } = useResource<Settings>('settings.php')
  const { pathname, hash, key } = useLocation()
  const navigation = useNavigationType()
  const [params, setParams] = useSearchParams()
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const [menu, setMenu] = useState(false)
  const [casting, setCasting] = useState(false)
  const [arriba, setArriba] = useState(true)
  const openCasting = useCallback(() => setCasting(true), [])
  const count = useCasting().length
  const loaded = settings !== null
  const profile = pathname.startsWith('/modelo/')

  useAnalitica(settings)
  useJsonLd('agencia', settings && agencyLd(settings, settings.nombre_agencia || DEFAULT_NAME))

  // Enlace compartido (?casting=MOD-01,MOD-04): se suma a lo elegido y se abre el cajón.
  const shared = params.get('casting')
  useEffect(() => {
    if (shared === null) return
    addCodes(parseCodes(shared))
    setCasting(true)
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete('casting')
        return next
      },
      { replace: true },
    )
  }, [shared, setParams])

  // Se anota la altura de cada página para recuperarla con "atrás".
  const entry = useRef(key)
  useLayoutEffect(() => {
    entry.current = key
  }, [key])
  useEffect(() => {
    const onScroll = () => {
      recordarAltura(entry.current)
      setArriba(window.scrollY < 120)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Al cambiar de página: arriba (o donde se estaba, al volver atrás) y con el foco en
  // el contenido (lectores de pantalla).
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    main.current?.focus({ preventScroll: true })
    const volver = navigation === 'POP' ? volverAAltura(key) : undefined
    if (!volver) document.documentElement.scrollTo?.({ top: 0, behavior: 'instant' })
    return volver
    // Solo al cambiar de página: la clave también cambia al filtrar el catálogo.
  }, [pathname])
  useEffect(() => setMenu(false), [key])

  // Los anclajes (#contacto, #preguntas) existen cuando llegan los datos. El foco
  // va con la vista: si no, el siguiente Tab volvería al menú.
  // Desde el menú se repite al cerrarse, porque devuelve el foco a su botón.
  const anclaDelMenu = useRef(false)
  const [salto, setSalto] = useState(0)
  const failed = error !== null
  useEffect(() => {
    if (!hash || !(loaded || failed)) return
    const id = hash.slice(1)
    document.getElementById(id)?.focus({ preventScroll: true })
    // Lo que hay encima (perfiles, servicios) puede llegar después y empujarlo.
    return colocarMientrasCarga(() => {
      document.getElementById(id)?.scrollIntoView?.()
      return false
    })
  }, [hash, key, loaded, failed, salto])

  const nav = NAV.filter((item) => item.to !== '/#preguntas' || settings?.faqs.length)
  const whatsapp = settings ? soloDigitos(settings.whatsapp) : ''
  const mensaje = profile ? `Hola, me interesa este perfil:\n${window.location.origin}${pathname}` : 'Hola, quiero una cotización.'

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <SiteContext value={{ settings, error, reload, openCasting }}>
          <div className={`flex min-h-screen flex-col ${profile ? 'con-comp-card' : ''}`}>
            <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3">
              Saltar al contenido
            </a>
            <header className="sticky top-0 z-30 h-18 border-b border-linea bg-papel/85 backdrop-blur-md">
              <div className="marco grid h-full grid-cols-[1fr_auto] items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
                <Link to="/" className="flex min-h-11 min-w-0 items-center justify-self-start text-[1.375rem] sm:text-2xl">
                  <Logo />
                </Link>
                <nav aria-label="Principal" className="max-lg:hidden">
                  <ul className="flex gap-10">
                    {nav.map((item) => (
                      <li key={item.to}>
                        {item.to.includes('#') ? (
                          <Link to={item.to} className={NAV_LINK}>
                            {item.label}
                          </Link>
                        ) : (
                          <NavLink to={item.to} className={NAV_LINK}>
                            {item.label}
                          </NavLink>
                        )}
                      </li>
                    ))}
                  </ul>
                </nav>
                <div className="flex items-center gap-1 justify-self-end">
                  <button type="button" className="boton min-h-11 gap-2 px-4 sm:px-5" aria-haspopup="dialog" onClick={openCasting}>
                    <UsersRound aria-hidden="true" className="size-4" strokeWidth={1.5} />
                    Casting ({count})
                  </button>
                  <button
                    type="button"
                    aria-label="Abrir el menú"
                    aria-haspopup="dialog"
                    className="-mr-3 grid size-11 place-items-center lg:hidden"
                    onClick={() => setMenu(true)}
                  >
                    <Menu aria-hidden="true" className="size-5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            </header>

            {/* min-h: el pie no asoma antes que el contenido y no da un salto al llegar este. */}
            <main id="contenido" ref={main} tabIndex={-1} className="min-h-svh grow">
              <Outlet />
            </main>
            <Footer />

            {whatsapp && (
              <aside aria-label="Contacto rápido">
                {/* En el móvil taparía las categorías de la portada: aparece al bajar. */}
                <a
                  href={whatsappUrl(whatsapp, mensaje)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Escribir por WhatsApp"
                  className={`fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 grid size-12 place-items-center rounded-full border border-white/25 bg-tinta text-white shadow-lg transition hover:bg-white hover:text-tinta sm:right-6 sm:bottom-6 ${
                    pathname === '/' && arriba ? 'max-sm:invisible max-sm:opacity-0' : ''
                  }`}
                >
                  <WhatsAppIcon />
                </a>
              </aside>
            )}

            <Panel
              open={menu}
              onClose={() => setMenu(false)}
              onExited={() => {
                if (anclaDelMenu.current) setSalto((n) => n + 1)
                anclaDelMenu.current = false
              }}
              label="Menú"
              side="full"
              className="sobre-oscuro bg-tinta text-white"
            >
              <div className="marco flex h-18 shrink-0 items-center justify-between">
                <Logo className="text-[1.375rem]" />
                <button type="button" aria-label="Cerrar" className="-mr-3 grid size-11 place-items-center" onClick={() => setMenu(false)}>
                  <X aria-hidden="true" className="size-5" strokeWidth={1.5} />
                </button>
              </div>
              <nav aria-label="Menú" className="marco grow overflow-y-auto py-8">
                <ul>
                  {[...nav, { to: '/#contacto', label: 'Contacto' }].map((item, i) => (
                    <m.li
                      key={item.to}
                      className="border-b border-white/15"
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, ease: SUAVE, delay: 0.1 + i * 0.05 }}
                    >
                      <Link
                        to={item.to}
                        className="titular block py-4 text-5xl"
                        onClick={() => {
                          anclaDelMenu.current = item.to.includes('#')
                        }}
                      >
                        {item.label}
                      </Link>
                    </m.li>
                  ))}
                </ul>
                <Link to="/postulate" className="mt-8 inline-flex min-h-11 items-center text-white/75">
                  ¿Eres modelo o edecán? Postúlate
                </Link>
              </nav>
            </Panel>
            <Casting open={casting} onClose={() => setCasting(false)} />
          </div>
        </SiteContext>
      </MotionConfig>
    </LazyMotion>
  )
}
