import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiSend } from '../lib/api'
import { uploadUrl } from '../lib/media'
import type { Service } from '../lib/types'
import ImagePicker from './ImagePicker'
import ListStatus from './ListStatus'
import {
  Checkbox,
  ConfirmDialog,
  ErrorMessage,
  focusById,
  MoveButtons,
  PAGE_TITLE_ID,
  PageTitle,
  PANEL,
  SMALL,
  Success,
  TextArea,
  TextField,
  useFocusNext,
  VisibleSwitch,
} from './ui'
import { useUnsavedWarning } from './unsaved'
import { uploadImage } from './upload'
import { useAdminList } from './useAdminList'

const toApi = <T extends { inclusiones: string }>(values: T) => ({
  ...values,
  inclusiones: values.inclusiones
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean),
})

interface FormProps {
  service?: Service
  notice: string
  onSaved: (service: Service, created: boolean) => void
  onClose: () => void
  onDirty: (dirty: boolean) => void
}

function ServiceForm({ service, notice, onSaved, onClose, onDirty }: FormProps) {
  const [values, setValues] = useState(() => ({
    nombre: service?.nombre ?? '',
    descripcion: service?.descripcion ?? '',
    tarifa: service?.tarifa ?? '',
    /** Una por línea en el formulario; la API recibe una lista. */
    inclusiones: (service?.inclusiones ?? []).join('\n'),
    visible: service?.visible ?? true,
  }))
  const [baseline, setBaseline] = useState(values)
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline)
  useUnsavedWarning(dirty)
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  // El interruptor de la fila también cambia la visibilidad: el formulario la sigue.
  const visible = service?.visible
  useEffect(() => {
    if (visible === undefined) return
    setValues((previous) => ({ ...previous, visible }))
    setBaseline((previous) => ({ ...previous, visible }))
  }, [visible])
  const focusNext = useFocusNext()
  const [image, setImage] = useState(service?.imagen ?? null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(notice)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)

  const set = (key: keyof typeof values) => (value: string | boolean) => {
    setSaved('')
    setValues((previous) => ({ ...previous, [key]: value }))
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setError('')
    setSaved('')
    setBusy(true)
    try {
      await action()
    } catch (failure) {
      setError((failure as Error).message)
    }
    setBusy(false)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (service) {
        const updated = await apiSend<Service>('PUT', `services.php?id=${service.id}`, toApi(values))
        setBaseline(values)
        onSaved(updated, false)
        setSaved('Cambios guardados.')
      } else {
        onSaved(await apiSend<Service>('POST', 'services.php', toApi(values)), true)
      }
    })
  }

  // La imagen se guarda al momento, sin tocar lo que se esté escribiendo.
  const applyImage = (updated: Service) => {
    setImage(updated.imagen)
    onSaved(updated, false)
  }

  return (
    <div className={`${PANEL} grid w-full gap-4`}>
      <form onSubmit={submit} className="grid gap-4">
        <TextField label="Nombre del servicio" value={values.nombre} onChange={set('nombre')} required maxLength={120} autoFocus />
        <TextArea label="Descripción" value={values.descripcion} onChange={set('descripcion')} maxLength={5000} />
        <TextArea
          label="Qué incluye"
          hint="Una por línea, hasta 12. Por ejemplo: Capacitación de marca."
          value={values.inclusiones}
          onChange={set('inclusiones')}
          rows={4}
        />
        <TextField
          label="Tarifa"
          hint="Solo se ve en la web si activas las tarifas en Ajustes."
          value={values.tarifa}
          onChange={set('tarifa')}
          maxLength={80}
        />
        <Checkbox label="Visible en la web" checked={values.visible} onChange={set('visible')} />
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-tinta" aria-disabled={busy}>
            {service ? 'Guardar cambios' : 'Crear servicio'}
          </button>
          <button type="button" className="btn btn-linea" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </form>
      <ErrorMessage>{error}</ErrorMessage>
      <Success>{saved}</Success>

      {service && (
        <div className="grid justify-items-start gap-3 border-t border-borde pt-4">
          {image && <img src={uploadUrl(image)} alt="Imagen actual del servicio" className="aspect-4/3 w-60 max-w-full object-cover" />}
          <ImagePicker
            id={`imagen-servicio-${service.id}`}
            label={image ? 'Cambiar imagen' : 'Añadir imagen'}
            disabled={busy}
            onFiles={([file]) => run(async () => applyImage(await uploadImage<Service>('service', file, service.id)))}
          />
          {image && (
            <button
              type="button"
              className={`${SMALL} text-rojo underline`}
              aria-disabled={busy}
              onClick={() => !busy && setRemoving(true)}
            >
              Quitar imagen
            </button>
          )}
        </div>
      )}
      {removing && (
        <ConfirmDialog
          title="¿Quitar la imagen?"
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            setRemoving(false)
            void run(async () => {
              applyImage(await apiSend<Service>('PUT', `services.php?id=${service!.id}`, { imagen: null }))
              focusNext(`imagen-servicio-${service!.id}`)
            })
          }}
        >
          <p>El archivo se borra del sitio. No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}

export default function Services() {
  const list = useAdminList<Service>('services.php')
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [justCreated, setJustCreated] = useState<number | null>(null)
  const [doomed, setDoomed] = useState<Service | null>(null)

  // Formulario pedido mientras el abierto tiene cambios sin guardar.
  const [pending, setPending] = useState<{ target: number | 'new' | null } | null>(null)
  const dirty = useRef(false)
  const [onDirty] = useState(() => (value: boolean) => {
    dirty.current = value
  })
  const focusNext = useFocusNext()

  function show(target: number | 'new' | null) {
    // Al cerrar, el foco vuelve al botón que abrió el formulario.
    if (target === null) focusNext(editing === 'new' ? 'nuevo-servicio' : `editar-servicio-${editing}`)
    setJustCreated(null)
    setEditing(target)
  }
  function open(target: number | 'new' | null) {
    if (target === editing) return
    if (dirty.current) setPending({ target })
    else show(target)
  }
  const close = () => open(null)

  function saved(service: Service, created: boolean) {
    if (!created) return list.replace(service)
    list.add(service)
    setJustCreated(service.id)
    setEditing(service.id)
  }

  return (
    <>
      <PageTitle
        actions={
          <button id="nuevo-servicio" type="button" className="btn btn-tinta" onClick={() => open('new')}>
            Nuevo servicio
          </button>
        }
      >
        Servicios
      </PageTitle>
      {editing === 'new' && (
        <div className="mb-4">
          <ServiceForm notice="" onSaved={saved} onClose={close} onDirty={onDirty} />
        </div>
      )}
      <ListStatus list={list}>
        {list.items.length === 0 && <p>Todavía no hay servicios. Crea el primero con «Nuevo servicio».</p>}
        <ul className="grid gap-3">
          {list.items.map((service, index) => (
            <li key={service.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-3">
              <h2 className="nombre min-w-40 flex-1 text-lg">{service.nombre}</h2>
              <VisibleSwitch name={service.nombre} checked={service.visible} onToggle={() => list.toggle(service)} />
              <MoveButtons name={service.nombre} index={index} total={list.items.length} onMove={(d) => list.move(index, d)} />
              <button
                id={`editar-servicio-${service.id}`}
                type="button"
                className={`${SMALL} btn-linea`}
                aria-label={`Editar ${service.nombre}`}
                onClick={() => open(service.id)}>
                Editar
              </button>
              <button
                type="button"
                className={`${SMALL} text-rojo underline`}
                aria-label={`Eliminar ${service.nombre}`}
                onClick={() => setDoomed(service)}
              >
                Eliminar
              </button>
              {editing === service.id && (
                <ServiceForm
                  service={service}
                  notice={justCreated === service.id ? 'Servicio creado. Ahora puedes añadir su imagen.' : ''}
                  onSaved={saved}
                  onClose={close}
                  onDirty={onDirty}
                />
              )}
            </li>
          ))}
        </ul>
      </ListStatus>
      {doomed && (
        <ConfirmDialog
          title={`¿Eliminar el servicio ${doomed.nombre}?`}
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null)
            void list.remove(doomed).then((done) => done && focusById(PAGE_TITLE_ID))
          }}
        >
          <p>Se borran también sus datos y su imagen. No se puede deshacer.</p>
        </ConfirmDialog>
      )}
      {pending && (
        <ConfirmDialog
          title="¿Descartar los cambios sin guardar?"
          confirmLabel="Sí, descartar"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            setPending(null)
            show(pending.target)
          }}
        >
          <p>Lo que escribiste en este servicio se perderá.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
