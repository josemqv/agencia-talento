import { useState, type ComponentProps } from 'react'
import { Link } from 'react-router'
import QuoteButtons from '../components/QuoteButtons'
import { usePageSeo } from '../components/site'

const ETIQUETAS = {
  nombre: 'Nombre',
  ciudad: 'Ciudad',
  estatura: 'Estatura',
  idiomas: 'Idiomas',
  redes: 'Book o Instagram',
  experiencia: 'Experiencia',
}
type Campo = keyof typeof ETIQUETAS
const VACIO: Record<Campo, string> = { nombre: '', ciudad: '', estatura: '', idiomas: '', redes: '', experiencia: '' }

function mensaje(values: typeof VACIO): string {
  const lines = (Object.keys(ETIQUETAS) as Campo[])
    .filter((key) => values[key].trim())
    .map((key) => `${ETIQUETAS[key]}: ${values[key].trim()}${key === 'estatura' ? ' cm' : ''}`)
  return ['Hola, quiero postularme para la agencia. Soy mayor de edad.', '', ...lines].join('\n')
}

/** La postulación sale por WhatsApp o correo: el sitio no guarda datos de aspirantes. */
export default function Postulate() {
  const [values, setValues] = useState(VACIO)
  const [adult, setAdult] = useState(false)
  usePageSeo('/postulate')
  const set = (key: Campo, value: string) => setValues((previous) => ({ ...previous, [key]: value }))
  const campo = (key: Campo, props: ComponentProps<'input'> = {}) => (
    <label className="block min-w-0">
      <span className="rotulo text-piedra">{ETIQUETAS[key]}</span>
      <input className="campo" maxLength={200} {...props} value={values[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  )
  const nombre = values.nombre.trim()
  return (
    <div className="marco grid gap-12 py-14 lg:grid-cols-12 lg:py-24">
      <div className="lg:col-span-6">
        <h1 className="titular text-[clamp(3rem,6.5vw,6rem)]">
          Forma parte del <em>catálogo</em>
        </h1>
        <p className="mt-8 max-w-md text-piedra">
          Completa tus datos y envíalos a la agencia. En la conversación podrás adjuntar tres fotos recientes: rostro, medio cuerpo y
          cuerpo entero, con luz natural y sin filtros.
        </p>
      </div>
      <form className="grid content-start gap-7 lg:col-span-5 lg:col-start-8" onSubmit={(event) => event.preventDefault()}>
        {campo('nombre', { autoComplete: 'name', required: true })}
        <div className="grid grid-cols-2 gap-5">
          {campo('ciudad')}
          {campo('estatura', { inputMode: 'numeric', placeholder: 'En cm', maxLength: 3 })}
        </div>
        {campo('idiomas')}
        {campo('redes')}
        <label className="block">
          <span className="rotulo text-piedra">{ETIQUETAS.experiencia}</span>
          <textarea
            rows={3}
            maxLength={600}
            className="campo"
            value={values.experiencia}
            onChange={(e) => set('experiencia', e.target.value)}
          />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-tinta" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          Tengo 18 años o más
        </label>
        <div>
          {nombre && adult ? (
            <QuoteButtons verbo="Enviar" asunto={`Postulación: ${nombre}`} mensaje={mensaje(values)} />
          ) : (
            <p className="border-t border-linea pt-4">Escribe tu nombre y confirma tu edad para enviar la postulación.</p>
          )}
          <p className="mt-4 text-[0.8125rem] text-piedra">
            Tus datos van directo a la agencia y no se guardan en este sitio. Consulta la{' '}
            <Link to="/privacidad" className="underline underline-offset-4">
              política de privacidad
            </Link>
            .
          </p>
        </div>
      </form>
    </div>
  )
}
