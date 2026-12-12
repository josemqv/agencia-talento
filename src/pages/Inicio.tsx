import { Link } from 'react-router'
import QuoteButtons from '../components/QuoteButtons'
import ServiceList from '../components/ServiceList'
import Silhouette from '../components/Silhouette'
import { DEFAULT_NAME, useSite, useTitle } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import TalentGrid from '../components/TalentCard'
import { photosMainFirst, uploadUrl } from '../lib/media'
import type { Evento, Service, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'

/** Escalonado de las fotos de portada, como un grupo sobre el ciclorama. */
const STEPS = ['mt-10', '', 'mt-20', 'mt-6 max-sm:hidden']
const SECTION_TITLE = 'titular text-3xl sm:text-5xl'

export default function Inicio() {
  const { settings, error, reload } = useSite()
  const talents = useResource<Talent[]>('talent.php')
  const services = useResource<Service[]>('services.php')
  const events = useResource<Evento[]>('events.php')
  useTitle()

  if (error) {
    return (
      <div className="px-4">
        <ErrorState message={error.message} onRetry={reload} />
      </div>
    )
  }
  if (!settings) return <Loading />

  const all = talents.data ?? []
  const gallery = (events.data ?? []).filter((event) => event.imagen)
  // La portada usa la foto del primer evento; sin eventos queda el color liso.
  const cover = gallery[0]?.imagen

  return (
    <>
      <section className="sobre-oscuro relative isolate bg-cobalto text-white">
        {cover && (
          <>
            <img src={uploadUrl(cover)} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-noche/90 via-noche/75 to-noche/45" />
          </>
        )}
        <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-12 sm:px-8 lg:min-h-[38rem] lg:grid-cols-2 lg:pt-20">
          <div className={`self-center lg:pb-20 ${all.length === 0 ? 'pb-14' : ''}`}>
            <h1 className="titular text-[clamp(2.25rem,8vw,4.5rem)] uppercase lg:text-[clamp(2.5rem,4.6vw,4.25rem)]">
              {settings.hero_titulo || settings.nombre_agencia || DEFAULT_NAME}
            </h1>
            {settings.hero_texto && <p className="mt-5 max-w-prose text-lg whitespace-pre-line">{settings.hero_texto}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/catalogo" className="btn btn-blanco grow sm:grow-0">
                Ver el catálogo
              </Link>
              <QuoteButtons className="grow sm:grow-0" asunto="Cotización" mensaje="Hola, quiero una cotización." />
            </div>
          </div>
          {all.length > 0 && (
            <ul aria-label="Talento destacado" className="grid grid-cols-3 items-end gap-2 self-end sm:grid-cols-4 sm:gap-3">
              {all.slice(0, 4).map((talent, index) => {
                const photo = photosMainFirst(talent.fotos)[0]
                return (
                  <li key={talent.id} className={STEPS[index]}>
                    <Link to={`/modelo/${talent.slug}`} className="relative block">
                      {photo ? (
                        <img src={uploadUrl(photo.archivo)} alt="" className="aspect-9/16 w-full object-cover" />
                      ) : (
                        <Silhouette className="aspect-9/16 w-full" />
                      )}
                      <span className="nombre absolute bottom-0 left-0 max-w-full bg-white px-2 py-1 text-xs text-black sm:text-sm">
                        {talent.nombre}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-20 px-4 pt-16 sm:px-8">
        {settings.metricas.length > 0 && (
          <dl className="grid grid-cols-2 gap-8 md:flex md:flex-wrap md:justify-between">
            {settings.metricas.map((metric, index) => (
              <div key={index} className="flex flex-col-reverse justify-end">
                <dt className="text-grafito">{metric.etiqueta}</dt>
                <dd className="titular text-4xl text-cobalto sm:text-5xl">{metric.valor}</dd>
              </div>
            ))}
          </dl>
        )}

        <section aria-labelledby="talento">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="talento" className={SECTION_TITLE}>
              Talento
            </h2>
            <Link to="/catalogo" className="enlace inline-flex min-h-11 items-center font-semibold">
              Ver todo el catálogo
            </Link>
          </div>
          {talents.error ? (
            <ErrorState message={talents.error.message} onRetry={talents.reload} />
          ) : talents.loading ? (
            <Loading>Cargando perfiles…</Loading>
          ) : all.length === 0 ? (
            <p className="text-grafito">Pronto publicaremos nuestros perfiles. Escríbenos y te enviamos opciones.</p>
          ) : (
            <TalentGrid talents={all.slice(0, 8)} />
          )}
        </section>

        {services.error && <ErrorState message={services.error.message} onRetry={services.reload} />}
        {services.data && services.data.length > 0 && (
          <section aria-labelledby="servicios">
            <h2 id="servicios" className={`${SECTION_TITLE} mb-8`}>
              Servicios
            </h2>
            <ServiceList services={services.data} heading="h3" />
          </section>
        )}

        {gallery.length > 0 && (
          <section aria-labelledby="eventos">
            <h2 id="eventos" className={`${SECTION_TITLE} mb-8`}>
              Eventos realizados
            </h2>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {gallery.map((event) => (
                <li key={event.id}>
                  <figure>
                    <img src={uploadUrl(event.imagen!)} alt="" loading="lazy" className="aspect-4/3 w-full bg-fondo object-cover" />
                    <figcaption className="nombre mt-2">{event.nombre}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}

        {settings.sobre_texto && (
          <section aria-labelledby="nosotros">
            <h2 id="nosotros" className={SECTION_TITLE}>
              Sobre nosotros
            </h2>
            <p className="mt-5 max-w-prose text-lg whitespace-pre-line">{settings.sobre_texto}</p>
          </section>
        )}

        {settings.faqs.length > 0 && (
          <section id="preguntas" tabIndex={-1} aria-labelledby="preguntas-titulo">
            <h2 id="preguntas-titulo" className={`${SECTION_TITLE} mb-6`}>
              Preguntas frecuentes
            </h2>
            <div className="max-w-3xl">
              {settings.faqs.map((faq) => (
                <details key={faq.id} className="group border-b border-borde">
                  <summary className="flex min-h-14 items-center justify-between gap-4 py-3 text-lg font-semibold">
                    {faq.pregunta}
                    <span aria-hidden="true" className="text-2xl text-cobalto group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="pb-5 whitespace-pre-line">{faq.respuesta}</p>
                </details>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
