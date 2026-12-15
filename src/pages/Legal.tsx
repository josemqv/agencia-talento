import { usePageSeo, useSite } from '../components/site'
import { ErrorState } from '../components/States'
import { PAGES } from '../lib/seo'
import { bloques } from '../lib/texto'

/** Privacidad y términos: los textos se escriben en el panel. */
export default function Legal({ campo }: { campo: 'privacidad' | 'terminos' }) {
  const { settings, error, reload } = useSite()
  usePageSeo(`/${campo}`)
  const blocks = settings ? bloques(settings[campo]) : []
  return (
    <div className="marco grid gap-10 py-14 lg:grid-cols-12 lg:py-24">
      <h1 className="titular text-[clamp(2.5rem,5vw,4.5rem)] lg:col-span-5">{PAGES[`/${campo}`][0]}</h1>
      <div className="max-w-prose lg:col-span-7">
        {error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : !settings ? (
          <p aria-busy="true">Cargando…</p>
        ) : blocks.length === 0 ? (
          <p>Estamos preparando este texto. Si tienes dudas, escríbenos.</p>
        ) : (
          blocks.map((block, i) => (
            <section key={i} className="mb-8">
              {block.titulo && <h2 className="mb-2 font-serif text-2xl font-medium">{block.titulo}</h2>}
              <p className="whitespace-pre-line text-piedra">{block.texto}</p>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
