import { useState, type FormEvent } from 'react'
import { ErrorState, Loading } from '../components/States'
import { apiSend } from '../lib/api'
import { uploadUrl } from '../lib/media'
import type { Settings as SiteSettings } from '../lib/types'
import { useResource } from '../lib/useResource'
import ImagePicker from './ImagePicker'
import {
  Checkbox,
  ConfirmDialog,
  ErrorMessage,
  MoveButtons,
  PageTitle,
  PANEL,
  SMALL,
  Success,
  TextArea,
  TextField,
  useFocusNext,
} from './ui'
import { useUnsavedWarning } from './unsaved'
import { uploadImage } from './upload'

type TextKey = Exclude<keyof SiteSettings, 'logo' | 'metricas' | 'faqs' | 'mostrar_tarifas'>

/** Filas con una clave local: los id de las preguntas cambian al guardar. */
let nextKey = 0
const keyed = <T,>(row: T) => ({ ...row, key: ++nextKey })

function move<T>(rows: T[], index: number, delta: number): T[] {
  const next = [...rows]
  const [row] = next.splice(index, 1)
  next.splice(index + delta, 0, row)
  return next
}

/** Al quitar una fila, el foco pasa al "Quitar" de la vecina o, sin filas, a "Añadir". */
function removeRow<T extends { key: number }>(rows: T[], index: number, prefix: string, focusNext: (id: string) => void) {
  const rest = rows.filter((_, i) => i !== index)
  const neighbour = rest[Math.min(index, rest.length - 1)]
  focusNext(neighbour ? `quitar-${prefix}-${neighbour.key}` : `anadir-${prefix}`)
  return rest
}

function Form({ settings }: { settings: SiteSettings }) {
  const [values, setValues] = useState(settings)
  const [metrics, setMetrics] = useState(() => settings.metricas.map((m) => keyed(m)))
  const [faqs, setFaqs] = useState(() => settings.faqs.map((f) => keyed({ pregunta: f.pregunta, respuesta: f.respuesta })))
  const [logo, setLogo] = useState(settings.logo)
  const [logoError, setLogoError] = useState('')
  const [removingLogo, setRemovingLogo] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)

  const focusNext = useFocusNext()

  // Lo que se envía al guardar (el logo va aparte).
  const { logo: _logo, metricas: _metricas, faqs: _faqs, ...rest } = values
  const payload = {
    ...rest,
    metricas: metrics.map(({ etiqueta, valor }) => ({ etiqueta, valor })),
    faqs: faqs.map(({ pregunta, respuesta }) => ({ pregunta, respuesta })),
  }
  const [baseline, setBaseline] = useState(() => JSON.stringify(payload))
  useUnsavedWarning(JSON.stringify(payload) !== baseline)

  const touch = () => setSaved('')
  const bind = (key: TextKey) => ({
    value: values[key],
    onChange: (value: string) => {
      touch()
      setValues((previous) => ({ ...previous, [key]: value }))
    },
  })

  // El logo se guarda al momento; solo se actualiza el logo, no el resto del formulario.
  async function changeLogo(action: () => Promise<SiteSettings>) {
    if (busy) return
    setLogoError('')
    setBusy(true)
    try {
      setLogo((await action()).logo)
    } catch (failure) {
      setLogoError((failure as Error).message)
    }
    setBusy(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setSaved('')
    setBusy(true)
    try {
      await apiSend('PUT', 'settings.php', payload)
      setBaseline(JSON.stringify(payload))
      setSaved('Ajustes guardados.')
    } catch (failure) {
      setError((failure as Error).message)
    }
    setBusy(false)
  }

  const group = `${PANEL} grid gap-4`
  const title = (text: string) => <h2 className="nombre text-xl">{text}</h2>

  return (
    <div className="grid gap-4">
      <section className={`${group} justify-items-start`}>
        {title('Logo')}
        <p className="text-sm text-grafito">Sin logo se muestra el nombre de la agencia. Se guarda al elegirlo.</p>
        {logo && <img src={uploadUrl(logo)} alt="Logo actual" className="max-h-24 max-w-full" />}
        <ImagePicker
          id="selector-logo"
          label={logo ? 'Cambiar logo' : 'Subir logo'}
          disabled={busy}
          onFiles={([file]) => changeLogo(() => uploadImage<SiteSettings>('logo', file))}
        />
        {logo && (
          <button
            type="button"
            className={`${SMALL} text-rojo underline`}
            aria-disabled={busy}
            onClick={() => !busy && setRemovingLogo(true)}
          >
            Quitar logo
          </button>
        )}
        <ErrorMessage>{logoError}</ErrorMessage>
      </section>

      <form onSubmit={submit} className="grid gap-4">
        <section className={group}>
          {title('Agencia y contacto')}
          <TextField label="Nombre de la agencia" {...bind('nombre_agencia')} maxLength={120} />
          <TextField
            label="WhatsApp"
            type="tel"
            hint="Con código de país, por ejemplo +52 55 1234 5678. Vacío: no se muestra el botón de WhatsApp."
            {...bind('whatsapp')}
            maxLength={30}
          />
          <TextField
            label="Correo para cotizaciones"
            type="email"
            hint="Vacío: no se muestra el botón de correo."
            {...bind('correo')}
            maxLength={190}
          />
          <TextField label="Teléfono de la agencia" type="tel" {...bind('telefono')} maxLength={30} />
          <TextField label="Dirección" {...bind('direccion')} maxLength={190} />
        </section>

        <section className={group}>
          {title('Redes sociales')}
          <p className="text-sm text-grafito">Pega la dirección completa, que empiece por https://. Las vacías no se muestran.</p>
          <TextField label="Instagram" type="url" {...bind('instagram')} maxLength={255} />
          <TextField label="Facebook" type="url" {...bind('facebook')} maxLength={255} />
          <TextField label="TikTok" type="url" {...bind('tiktok')} maxLength={255} />
        </section>

        <section className={group}>
          {title('Textos de la web')}
          <TextField label="Título de portada" {...bind('hero_titulo')} maxLength={160} />
          <TextArea label="Texto de portada" {...bind('hero_texto')} maxLength={5000} />
          <TextArea label="Sobre nosotros" {...bind('sobre_texto')} maxLength={5000} />
        </section>

        <section className={group}>
          {title('Cifras destacadas')}
          <p className="text-sm text-grafito">Por ejemplo «Eventos atendidos» y «300». Máximo 12.</p>
          {metrics.map((metric, i) => {
            const update = (field: 'etiqueta' | 'valor') => (value: string) => {
              touch()
              setMetrics(metrics.map((m) => (m.key === metric.key ? { ...m, [field]: value } : m)))
            }
            return (
              <div key={metric.key} className="flex flex-wrap items-end gap-3 border-t border-borde pt-3">
                <div className="min-w-32 flex-1">
                  <TextField label={`Cifra ${i + 1}`} value={metric.valor} onChange={update('valor')} required maxLength={20} />
                </div>
                <div className="min-w-48 flex-2">
                  <TextField label={`Qué cuenta la cifra ${i + 1}`} value={metric.etiqueta} onChange={update('etiqueta')} required maxLength={60} />
                </div>
                <MoveButtons name={`la cifra ${i + 1}`} index={i} total={metrics.length} onMove={(d) => setMetrics(move(metrics, i, d))} />
                <button
                  id={`quitar-cifra-${metric.key}`}
                  type="button"
                  className={`${SMALL} text-rojo underline`}
                  aria-label={`Quitar la cifra ${i + 1}`}
                  onClick={() => setMetrics(removeRow(metrics, i, 'cifra', focusNext))}
                >
                  Quitar
                </button>
              </div>
            )
          })}
          <div>
            <button
              id="anadir-cifra"
              type="button"
              className="btn btn-linea"
              aria-disabled={metrics.length >= 12}
              onClick={() => metrics.length < 12 && setMetrics([...metrics, keyed({ etiqueta: '', valor: '' })])}
            >
              Añadir cifra
            </button>
          </div>
        </section>

        <section className={group}>
          {title('Preguntas frecuentes')}
          {faqs.map((faq, i) => {
            const update = (field: 'pregunta' | 'respuesta') => (value: string) => {
              touch()
              setFaqs(faqs.map((f) => (f.key === faq.key ? { ...f, [field]: value } : f)))
            }
            return (
              <div key={faq.key} className="grid gap-3 border-t border-borde pt-3">
                <TextField label={`Pregunta ${i + 1}`} value={faq.pregunta} onChange={update('pregunta')} required maxLength={255} />
                <TextArea label={`Respuesta ${i + 1}`} value={faq.respuesta} onChange={update('respuesta')} required maxLength={5000} rows={3} />
                <div className="flex gap-3">
                  <MoveButtons name={`la pregunta ${i + 1}`} index={i} total={faqs.length} onMove={(d) => setFaqs(move(faqs, i, d))} />
                  <button
                    id={`quitar-pregunta-${faq.key}`}
                    type="button"
                    className={`${SMALL} text-rojo underline`}
                    aria-label={`Quitar la pregunta ${i + 1}`}
                    onClick={() => setFaqs(removeRow(faqs, i, 'pregunta', focusNext))}
                  >
                    Quitar
                  </button>
                </div>
              </div>
            )
          })}
          <div>
            <button
              id="anadir-pregunta"
              type="button"
              className="btn btn-linea"
              aria-disabled={faqs.length >= 50}
              onClick={() => faqs.length < 50 && setFaqs([...faqs, keyed({ pregunta: '', respuesta: '' })])}
            >
              Añadir pregunta
            </button>
          </div>
        </section>

        <section className={group}>
          {title('Tarifas')}
          <Checkbox
            label="Mostrar las tarifas en la web"
            checked={values.mostrar_tarifas}
            onChange={(mostrar_tarifas) => {
              touch()
              setValues((previous) => ({ ...previous, mostrar_tarifas }))
            }}
          />
          <p className="text-sm text-grafito">Si está desmarcado, los visitantes no ven ninguna tarifa.</p>
        </section>

        <ErrorMessage>{error}</ErrorMessage>
        <Success>{saved}</Success>
        <div>
          <button type="submit" className="btn btn-cobalto w-full sm:w-auto" aria-disabled={busy}>
            Guardar cambios
          </button>
        </div>
      </form>

      {removingLogo && (
        <ConfirmDialog
          title="¿Quitar el logo?"
          onCancel={() => setRemovingLogo(false)}
          onConfirm={() => {
            setRemovingLogo(false)
            void changeLogo(async () => {
              const updated = await apiSend<SiteSettings>('PUT', 'settings.php', { logo: null })
              focusNext('selector-logo')
              return updated
            })
          }}
        >
          <p>El archivo se borra del sitio. No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

export default function Settings() {
  const settings = useResource<SiteSettings>('settings.php')
  return (
    <>
      <PageTitle>Ajustes</PageTitle>
      {settings.error ? (
        <ErrorState message={settings.error.message} onRetry={settings.reload} />
      ) : !settings.data ? (
        <Loading />
      ) : (
        <Form settings={settings.data} />
      )}
    </>
  )
}
