import { photosMainFirst, uploadUrl } from '../lib/media'
import { lista } from '../lib/texto'
import type { Talent } from '../lib/types'
import Logo from './Logo'
import Monograma from './Monograma'
import { useSite } from './site'

/** Ficha imprimible en una página A4. Solo se ve al imprimir (ver index.css). */
export default function CompCard({ talent, facts, category }: { talent: Talent; facts: [string, string][]; category?: string }) {
  const { settings } = useSite()
  const [main, ...others] = photosMainFirst(talent.fotos)
  const small = others.slice(0, 3)
  return (
    <section aria-hidden="true" className="comp-card hidden h-[270mm] flex-col text-[9pt] leading-snug print:flex">
      <div className="flex items-center justify-between border-b border-tinta pb-[4mm]">
        <Logo className="text-[18pt]" height="h-[10mm]" />
        <span className="rotulo flex gap-[6mm]">
          {category && <span>{category}</span>}
          <span>{talent.codigo}</span>
        </span>
      </div>
      <p className="titular py-[5mm] text-[40pt]">{talent.nombre}</p>
      <div className={`grid min-h-0 grow grid-rows-1 gap-[3mm] ${small.length ? 'grid-cols-[2fr_1fr]' : ''}`}>
        {main ? (
          <img src={uploadUrl(main.archivo, 1200)} alt="" className="size-full min-h-0 object-cover object-top" />
        ) : (
          <Monograma nombre={talent.nombre} className="size-full" />
        )}
        {small.length > 0 && (
          <div className="flex min-h-0 flex-col gap-[3mm]">
            {small.map((photo) => (
              <img key={photo.id} src={uploadUrl(photo.archivo, 1200)} alt="" className="min-h-0 w-full flex-1 object-cover object-top" />
            ))}
          </div>
        )}
      </div>
      <dl className="mt-[5mm] grid grid-cols-4 gap-x-[6mm]">
        {facts.map(([label, value]) => (
          <div key={label} className="border-t border-linea py-[2mm]">
            <dt className="text-[7pt] tracking-widest text-piedra uppercase">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {talent.especialidades && <p className="border-t border-linea pt-[2mm]">{lista(talent.especialidades).join(', ')}</p>}
      <div className="mt-[4mm] flex justify-between gap-[6mm] border-t border-tinta pt-[3mm]">
        {[settings?.whatsapp, settings?.correo, `${window.location.host}/modelo/${talent.slug}`].filter(Boolean).map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </section>
  )
}

/** Espera a las fotos y abre la impresión; el título será el nombre del PDF. */
export async function printCompCard(talent: Talent) {
  const photos = [...document.querySelectorAll<HTMLImageElement>('.comp-card img')]
  await Promise.allSettled(photos.map((photo) => photo.decode()))
  const title = document.title
  document.title = `Comp card ${talent.nombre} ${talent.codigo}`
  window.addEventListener('afterprint', () => (document.title = title), { once: true })
  window.print()
}
