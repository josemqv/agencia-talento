import { m } from 'framer-motion'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import Enfasis from '../components/Enfasis'
import Reveal, { SUAVE } from '../components/Reveal'
import { Eventos, Metricas, Sectores, TITULO } from '../components/Secciones'
import ServiceIndex from '../components/ServiceIndex'
import { useAgency, useSeo, useSite } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import TalentGrid from '../components/TalentCard'
import { uploadUrl } from '../lib/media'
import { faqLd, resumen, useJsonLd } from '../lib/seo'
import type { Category, Evento, Faq, Service, Settings, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

const entrada = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 1, ease: SUAVE, delay },
})

function Hero({ settings, cover, categories }: { settings: Settings; cover?: string | null; categories: Category[] }) {
  const { openCasting } = useSite()
  const agency = useAgency()
  return (
    <section className="sobre-oscuro relative isolate flex min-h-[calc(100svh-4.5rem)] flex-col overflow-hidden bg-tinta text-white">
      {cover && (
        <div className="absolute inset-0 -z-10 overflow-hidden lg:left-1/2">
          <m.img
            src={uploadUrl(cover, 1600)}
            alt=""
            fetchPriority="high"
            className="size-full object-cover object-[50%_20%]"
            initial={{ scale: 1.06 }}
            animate={{ scale: 1 }}
            transition={{ duration: 2.2, ease: SUAVE }}
          />
          {/* Solo donde va el texto: abajo en el móvil, el borde izquierdo en escritorio. */}
          <div className="absolute inset-0 bg-linear-to-t from-tinta via-tinta/55 to-transparent lg:bg-linear-to-r lg:via-tinta/10 lg:via-25%" />
        </div>
      )}
      <div className="marco flex grow items-end py-10 lg:items-center lg:py-16">
        <div className="lg:w-[54%]">
          <m.h1 {...entrada(0.1)} className="titular text-[clamp(3.1rem,7.2vw,7.25rem)] leading-[0.95]">
            <Enfasis>{settings.hero_titulo || agency}</Enfasis>
          </m.h1>
          {settings.hero_texto && (
            <m.p {...entrada(0.25)} className="mt-6 max-w-md text-base whitespace-pre-line text-white/80 lg:mt-8 lg:text-lg">
              {settings.hero_texto}
            </m.p>
          )}
          <m.div {...entrada(0.4)} className="mt-8 flex flex-wrap items-center gap-x-9 gap-y-2 lg:mt-12">
            <Link to="/catalogo" className="boton boton-lleno">
              Explorar talento
            </Link>
            <button type="button" className="enlace" onClick={openCasting}>
              Solicitar casting <span aria-hidden="true">→</span>
            </button>
          </m.div>
        </div>
      </div>
      {categories.length > 0 && (
        <nav aria-label="Categorías" className="border-t border-white/20 bg-tinta/40 backdrop-blur-[2px]">
          <ul className="marco grid grid-cols-2 lg:grid-cols-4">
            {categories.slice(0, 4).map((category, i) => (
              <li key={category.id} className="border-white/20 max-lg:odd:border-r max-lg:nth-[n+3]:border-t lg:not-first:border-l">
                <Link
                  to={`/catalogo?categoria=${category.slug}`}
                  className={`rotulo flex min-h-14 items-center gap-2 py-3 transition hover:text-oro max-sm:tracking-[0.05em] lg:min-h-18 ${
                    i % 2 ? 'pl-4' : 'pr-2'
                  } ${i ? 'lg:pl-8' : ''}`}
                >
                  <span className="shrink-0 text-oro">{String(i + 1).padStart(2, '0')} /</span>
                  <span>{category.nombre}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  )
}

function Preguntas({ faqs }: { faqs: Faq[] }) {
  useJsonLd('preguntas', faqs.length ? faqLd(faqs) : null)
  if (faqs.length === 0) return null
  return (
    <section id="preguntas" tabIndex={-1} aria-labelledby="preguntas-titulo" className="border-t border-linea">
      <div className="marco grid gap-10 py-20 lg:grid-cols-12 lg:py-32">
        <h2 id="preguntas-titulo" className={`${TITULO} lg:col-span-5`}>
          Preguntas <em>frecuentes</em>
        </h2>
        <div className="border-t border-linea lg:col-span-7">
          {faqs.map((faq) => (
            <details key={faq.id} className="group border-b border-linea">
              <summary className="flex min-h-18 list-none items-center justify-between gap-6 py-4 font-serif text-2xl leading-tight font-medium">
                {faq.pregunta}
                <Plus
                  aria-hidden="true"
                  className="size-5 shrink-0 text-bronce transition-transform duration-500 ease-suave group-open:rotate-45"
                  strokeWidth={1.25}
                />
              </summary>
              <p className="max-w-prose pb-7 whitespace-pre-line text-piedra">{faq.respuesta}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Inicio() {
  const { settings, error, reload } = useSite()
  const talents = useResource<Talent[]>('talent.php')
  const services = useResource<Service[]>('services.php')
  const events = useResource<Evento[]>('events.php')
  const categories = useResource<Category[]>('categories.php')
  useSeo({ path: '/', description: settings ? settings.seo_descripcion || resumen(settings.hero_texto) : undefined })

  if (error) {
    return (
      <div className="marco">
        <ErrorState message={error.message} onRetry={reload} />
      </div>
    )
  }
  if (!settings) return <Loading />

  const all = talents.data ?? []
  const starred = all.filter((talent) => talent.destacado)
  const featured = (starred.length > 0 ? starred : all).slice(0, 6)
  const eventos = events.data ?? []
  // Sin foto de portada se usa la del primer evento; sin ninguna, queda el negro liso.
  const cover = settings.hero_imagen ?? eventos.find((event) => event.imagen)?.imagen
  const [intro] = settings.sobre_texto.split(/\n\s*\n/)

  return (
    <>
      <Hero settings={settings} cover={cover} categories={categories.data ?? []} />

      {(intro || settings.metricas.length > 0) && (
        <section aria-label="Sobre la agencia" className="marco grid gap-12 py-20 lg:grid-cols-12 lg:py-32">
          {intro && (
            <Reveal className="lg:col-span-7">
              <p className="font-serif text-[clamp(1.75rem,3vw,2.75rem)] leading-[1.2]">{intro}</p>
              <Link to="/agencia" className="enlace mt-6 font-medium">
                Conoce la agencia
              </Link>
            </Reveal>
          )}
          <Reveal className="lg:col-span-4 lg:col-start-9 lg:self-end" delay={0.1}>
            <Metricas metricas={settings.metricas} />
          </Reveal>
        </section>
      )}

      <section aria-labelledby="talento" className="marco pb-20 lg:pb-48">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 lg:mb-16">
          <h2 id="talento" className={TITULO}>
            Talento <em>destacado</em>
          </h2>
          <Link to="/catalogo" className="enlace font-medium">
            Ver todo el catálogo
          </Link>
        </div>
        {talents.error ? (
          <ErrorState message={talents.error.message} onRetry={talents.reload} />
        ) : talents.loading ? (
          <p className="text-piedra">Cargando perfiles…</p>
        ) : all.length === 0 ? (
          <p className="text-piedra">Pronto publicaremos nuestros perfiles. Escríbenos y te enviamos opciones.</p>
        ) : (
          <TalentGrid talents={featured} lookbook />
        )}
      </section>

      {services.error && (
        <div className="marco">
          <ErrorState message={services.error.message} onRetry={services.reload} />
        </div>
      )}
      {services.data && services.data.length > 0 && (
        <section aria-labelledby="servicios" className="sobre-oscuro bg-tinta text-white">
          <div className="marco py-20 lg:py-32">
            <Reveal>
              <h2 id="servicios" className={`${TITULO} mb-10 lg:mb-16`}>
                Servicios para <em>eventos</em>
              </h2>
            </Reveal>
            <ServiceIndex services={services.data} />
          </div>
        </section>
      )}

      <Sectores sectores={settings.sectores} />
      <Eventos eventos={eventos} />
      <Preguntas faqs={settings.faqs} />
    </>
  )
}
