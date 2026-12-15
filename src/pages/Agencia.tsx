import { Link } from 'react-router'
import Reveal from '../components/Reveal'
import { Eventos, Metricas, Sectores } from '../components/Secciones'
import { usePageSeo, useSite } from '../components/site'
import { ErrorState, Loading } from '../components/States'
import { uploadUrl } from '../lib/media'
import type { Evento } from '../lib/types'
import { useResource } from '../lib/useResource'

export default function Agencia() {
  const { settings, error, reload } = useSite()
  const events = useResource<Evento[]>('events.php')
  usePageSeo('/agencia')

  if (error) {
    return (
      <div className="marco">
        <ErrorState message={error.message} onRetry={reload} />
      </div>
    )
  }
  if (!settings) return <Loading />

  const [intro, ...rest] = settings.sobre_texto.split(/\n\s*\n/)
  const eventos = events.data ?? []
  const photo = settings.hero_imagen ?? eventos.find((event) => event.imagen)?.imagen

  return (
    <>
      <section className="marco grid gap-10 py-14 lg:grid-cols-12 lg:gap-16 lg:py-24">
        <div className="lg:col-span-7 lg:self-center">
          <h1 className="titular text-[clamp(3rem,7vw,6.5rem)]">
            La <em>agencia</em>
          </h1>
          <p className="mt-8 max-w-2xl font-serif text-[clamp(1.5rem,2.4vw,2.125rem)] leading-[1.25]">
            {intro || 'Pronto contaremos aquí quiénes somos. Mientras tanto, escríbenos y te atendemos.'}
          </p>
          {rest.map((paragraph, i) => (
            <p key={i} className="mt-6 max-w-prose whitespace-pre-line text-piedra">
              {paragraph}
            </p>
          ))}
          <div className="mt-12">
            <Metricas metricas={settings.metricas} />
          </div>
        </div>
        {photo && <img src={uploadUrl(photo, 1200)} alt="" className="aspect-4/5 w-full bg-linea object-cover lg:col-span-5" />}
      </section>
      <Sectores sectores={settings.sectores} />
      <Eventos eventos={eventos} />
      <section className="border-t border-linea">
        <Reveal className="marco flex flex-wrap items-end justify-between gap-8 py-20 lg:py-28">
          <h2 className="titular max-w-2xl text-[clamp(2.25rem,4.5vw,4rem)]">
            ¿Eres modelo o edecán? <em>Trabaja con nosotros</em>
          </h2>
          <Link to="/postulate" className="boton">
            Postúlate
          </Link>
        </Reveal>
      </section>
    </>
  )
}
