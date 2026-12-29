import { useState, type FormEvent } from 'react'
import { apiSend } from '../lib/api'
import { uploadUrl } from '../lib/media'
import type { Evento } from '../lib/types'
import ImagePicker from './ImagePicker'
import ListStatus from './ListStatus'
import {
  ConfirmDialog,
  ErrorMessage,
  focusById,
  MoveButtons,
  PAGE_TITLE_ID,
  PageTitle,
  PANEL,
  SMALL,
  TextField,
  VisibleSwitch,
} from './ui'
import { uploadImage } from './upload'
import { useAdminList } from './useAdminList'

export default function Events() {
  const list = useAdminList<Evento>('events.php')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [doomed, setDoomed] = useState<Evento | null>(null)

  async function run(action: () => Promise<void>) {
    if (busy) return
    setError('')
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
      list.add(await apiSend<Evento>('POST', 'events.php', { nombre }))
      setNombre('')
    })
  }

  return (
    <>
      <PageTitle>Eventos</PageTitle>
      <p className="mb-4">Fotos de trabajos realizados. Si no subes una foto de portada en Ajustes, se usa la primera de esta lista.</p>
      <form onSubmit={submit} className={`${PANEL} mb-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end`}>
        <TextField label="Nombre del evento" value={nombre} onChange={setNombre} required maxLength={120} />
        <button type="submit" className="btn btn-tinta" aria-disabled={busy}>
          Añadir evento
        </button>
      </form>
      <ErrorMessage>{error}</ErrorMessage>
      <ListStatus list={list}>
        {list.items.length === 0 && <p>Todavía no hay eventos.</p>}
        <ul className="grid gap-3">
          {list.items.map((item, index) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-3">
              {item.imagen && <img src={uploadUrl(item.imagen, 300)} alt="" className="aspect-4/3 w-24 object-cover" />}
              <h2 className="nombre min-w-40 flex-1 text-lg">{item.nombre}</h2>
              <ImagePicker
                id={`imagen-evento-${item.id}`}
                label={item.imagen ? 'Cambiar foto' : 'Subir foto'}
                disabled={busy}
                onFiles={([file]) => run(async () => list.replace(await uploadImage<Evento>('event', file, item.id)))}
              />
              <VisibleSwitch name={item.nombre} checked={item.visible} onToggle={() => list.toggle(item)} />
              <MoveButtons name={item.nombre} index={index} total={list.items.length} onMove={(d) => list.move(index, d)} />
              <button
                type="button"
                className={`${SMALL} text-rojo underline`}
                aria-label={`Eliminar ${item.nombre}`}
                onClick={() => setDoomed(item)}
              >
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      </ListStatus>
      {doomed && (
        <ConfirmDialog
          title={`¿Eliminar el evento ${doomed.nombre}?`}
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null)
            void list.remove(doomed).then((done) => done && focusById(PAGE_TITLE_ID))
          }}
        >
          <p>Se borra también su foto. No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
