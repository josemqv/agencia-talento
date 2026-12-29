import { Check, Link2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { clearCodes, keepCodes, shareUrl, toggleCode, useCasting } from '../lib/casting'
import { EVENTOS, EXTRAS, JORNADAS, mensajeCasting, SOLICITUD_VACIA, type Solicitud } from '../lib/cotizacion'
import { photosMainFirst, uploadUrl } from '../lib/media'
import { metros } from '../lib/texto'
import type { Talent } from '../lib/types'
import { useResource } from '../lib/useResource'
import Monograma from './Monograma'
import Panel from './Panel'
import QuoteButtons from './QuoteButtons'
import { ErrorState, Loading } from './States'

// relative: contiene al input oculto; si no, al enfocarlo se desplazaría el cajón entero.
const CHIP =
  'rotulo relative flex min-h-11 cursor-pointer items-center justify-center border border-borde px-2 text-center tracking-[0.06em] transition has-checked:border-tinta has-checked:bg-tinta has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2'

const Campo = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block min-w-0">
    <span className="rotulo text-piedra">{label}</span>
    {children}
  </label>
)

function CopyLink({ url }: { url: string }) {
  const [state, setState] = useState<'' | 'copiado' | 'error'>('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setState('copiado')
    } catch {
      setState('error')
    }
  }
  return (
    <>
      <button type="button" className="inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline" onClick={copy}>
        {state === 'copiado' ? <Check aria-hidden="true" className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
        {state === 'copiado' ? 'Enlace copiado' : 'Copiar enlace'}
      </button>
      <span role="status" className={state === 'error' ? 'order-last w-full break-all' : 'sr-only'}>
        {state === 'copiado' && 'Enlace copiado.'}
        {state === 'error' && `Cópialo a mano: ${url}`}
      </span>
    </>
  )
}

function Selected({ talents }: { talents: Talent[] }) {
  return (
    <ul className="border-t border-linea">
      {talents.map((talent) => {
        const photo = photosMainFirst(talent.fotos)[0]
        return (
          <li key={talent.id} className="flex items-center gap-4 border-b border-linea py-3">
            {photo ? (
              <img src={uploadUrl(photo.archivo, 200)} alt="" className="h-20 w-15 shrink-0 object-cover object-top" />
            ) : (
              <Monograma nombre={talent.nombre} className="h-20 w-15 shrink-0" />
            )}
            <span className="min-w-0 grow">
              <span className="block font-serif text-xl leading-tight font-medium wrap-break-word">{talent.nombre}</span>
              <span className="flex flex-wrap gap-x-3 text-[0.8125rem] text-piedra">
                <span>{talent.codigo}</span>
                {talent.estatura && <span>{metros(talent.estatura)}</span>}
              </span>
            </span>
            <button
              type="button"
              aria-label={`Quitar a ${talent.nombre}`}
              className="grid size-11 shrink-0 place-items-center text-piedra hover:text-tinta"
              onClick={() => toggleCode(talent.codigo)}
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.5} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface ContentProps {
  solicitud: Solicitud
  onChange: (change: Partial<Solicitud>) => void
  onClose: () => void
}

function Content({ solicitud: s, onChange, onClose }: ContentProps) {
  const codes = useCasting()
  const { data, error, loading, reload } = useResource<Talent[]>('talent.php')
  // En el orden en que se eligieron; los que ya no están publicados no se envían.
  const chosen = codes.flatMap((code) => data?.find((t) => t.codigo === code) ?? [])
  useEffect(() => {
    if (data) keepCodes(data.map((t) => t.codigo))
  }, [data])
  const url = shareUrl(chosen.map((t) => t.codigo))

  return (
    <>
      <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4 sm:px-10">
        <h2 className="titular text-4xl">
          Tu <em>casting</em>
        </h2>
        <button type="button" aria-label="Cerrar" className="-mr-3 grid size-11 place-items-center" onClick={onClose}>
          <X aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="grow overflow-y-auto overscroll-contain px-6 pb-8 sm:px-10">
        {error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : loading ? (
          <Loading>Cargando perfiles…</Loading>
        ) : chosen.length === 0 ? (
          <div className="border-y border-linea py-6">
            <p>Todavía no has añadido perfiles. Elígelos en el catálogo o cuéntanos tu evento y te proponemos una selección.</p>
            <Link to="/catalogo" className="enlace mt-2 font-medium" onClick={onClose}>
              Explorar el catálogo
            </Link>
          </div>
        ) : (
          <>
            <Selected talents={chosen} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 pt-1 text-[0.8125rem]">
              <CopyLink key={url} url={url} />
              <button type="button" className="min-h-11 text-piedra underline-offset-4 hover:underline" onClick={clearCodes}>
                Vaciar el casting
              </button>
            </div>
          </>
        )}

        <form className="mt-8 grid gap-6" onSubmit={(event) => event.preventDefault()}>
          <h3 className="font-serif text-2xl font-medium">Sobre tu evento</h3>
          <Campo label="Tipo de evento">
            <select className="campo" value={s.evento} onChange={(e) => onChange({ evento: e.target.value })}>
              <option value="">Elige una opción</option>
              {EVENTOS.map((evento) => (
                <option key={evento}>{evento}</option>
              ))}
            </select>
          </Campo>
          <div className="grid grid-cols-2 gap-5">
            <Campo label="Desde">
              <input type="date" className="campo" value={s.desde} onChange={(e) => onChange({ desde: e.target.value })} />
            </Campo>
            <Campo label="Hasta">
              <input type="date" className="campo" min={s.desde} value={s.hasta} onChange={(e) => onChange({ hasta: e.target.value })} />
            </Campo>
          </div>
          <Campo label="Ciudad o lugar">
            <input className="campo" maxLength={120} value={s.ciudad} onChange={(e) => onChange({ ciudad: e.target.value })} />
          </Campo>
          <fieldset>
            <legend className="rotulo mb-2 text-piedra">Jornada</legend>
            <div className="grid grid-cols-3 gap-2">
              {JORNADAS.map((jornada) => (
                <label key={jornada} className={CHIP}>
                  <input
                    type="radio"
                    name="jornada"
                    className="sr-only"
                    checked={s.jornada === jornada}
                    onChange={() => onChange({ jornada })}
                  />
                  {jornada}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="rotulo mb-2 text-piedra">Extras</legend>
            <div className="grid grid-cols-2 gap-2">
              {EXTRAS.map((extra) => (
                <label key={extra} className={CHIP}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={s.extras.includes(extra)}
                    onChange={(e) =>
                      onChange({ extras: e.target.checked ? [...s.extras, extra] : s.extras.filter((other) => other !== extra) })
                    }
                  />
                  {extra}
                </label>
              ))}
            </div>
          </fieldset>
          <Campo label="Notas">
            <textarea rows={2} maxLength={600} className="campo" value={s.notas} onChange={(e) => onChange({ notas: e.target.value })} />
          </Campo>
        </form>
      </div>

      <div className="acento-oro border-t border-linea px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-10">
        <QuoteButtons
          verbo="Enviar"
          asunto={chosen.length ? `Cotización de casting (${chosen.length})` : 'Solicitud de casting'}
          mensaje={mensajeCasting(chosen, s)}
        />
      </div>
    </>
  )
}

/** Cajón "Tu casting". Lo escrito se conserva al cerrarlo y volver a abrirlo. */
export default function Casting({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [solicitud, setSolicitud] = useState(SOLICITUD_VACIA)
  return (
    <Panel open={open} onClose={onClose} label="Tu casting" className="bg-papel">
      <Content solicitud={solicitud} onChange={(change) => setSolicitud((previous) => ({ ...previous, ...change }))} onClose={onClose} />
    </Panel>
  )
}
