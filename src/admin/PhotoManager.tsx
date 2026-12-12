import { useState } from 'react'
import { apiSend } from '../lib/api'
import { uploadUrl } from '../lib/media'
import type { Photo } from '../lib/types'
import ImagePicker from './ImagePicker'
import { ConfirmDialog, ErrorMessage, PANEL, SMALL } from './ui'
import { uploadImage } from './upload'

interface Props {
  talentId: number
  name: string
  initial: Photo[]
}

export default function PhotoManager({ talentId, name, initial }: Props) {
  const [photos, setPhotos] = useState(initial)
  const [errors, setErrors] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [doomed, setDoomed] = useState<Photo | null>(null)

  async function upload(files: File[]) {
    setErrors([])
    setBusy(true)
    let done = 0
    for (const [i, file] of files.entries()) {
      setStatus(`Subiendo foto ${i + 1} de ${files.length}…`)
      try {
        setPhotos(await uploadImage<Photo[]>('talent', file, talentId))
        done++
      } catch (failure) {
        setErrors((previous) => [...previous, `${file.name}: ${(failure as Error).message}`])
      }
    }
    setStatus(done === 1 ? 'Se subió 1 foto.' : `Se subieron ${done} fotos.`)
    setBusy(false)
  }

  async function change(action: () => Promise<Photo[]>, message: string) {
    if (busy) return
    setErrors([])
    setStatus('')
    setBusy(true)
    try {
      setPhotos(await action())
      setStatus(message)
    } catch (failure) {
      setErrors([(failure as Error).message])
    }
    setBusy(false)
  }

  function move(index: number, delta: -1 | 1) {
    const ids = photos.map((p) => p.id)
    const [id] = ids.splice(index, 1)
    ids.splice(index + delta, 0, id)
    void change(
      () => apiSend<Photo[]>('PUT', 'upload.php?action=order', { talent_id: talentId, ids }),
      `Foto movida a la posición ${index + delta + 1}.`,
    )
  }

  return (
    <section id="fotos" aria-labelledby="fotos-titulo" className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="fotos-titulo" className="nombre text-xl">
          Fotos
        </h2>
        <ImagePicker label="Añadir fotos" multiple disabled={busy} onFiles={upload} />
      </div>
      <p className="mt-2 text-sm text-grafito">
        JPG, PNG o WebP de hasta 8 MB cada una. La foto principal es la portada del perfil.
      </p>
      <p role="status" className="mt-2 font-semibold">
        {status}
      </p>
      <ErrorMessage>
        {errors.length > 0 && errors.map((message) => <p key={message}>{message}</p>)}
      </ErrorMessage>

      {photos.length === 0 ? (
        <p className="mt-3">Este perfil todavía no tiene fotos.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => {
            const n = index + 1
            const first = index === 0
            const last = index === photos.length - 1
            return (
              <li key={photo.id} className="flex flex-col gap-2">
                <img src={uploadUrl(photo.archivo)} alt={`Foto ${n} de ${name}`} className="aspect-3/4 w-full bg-fondo object-cover" />
                {photo.principal ? (
                  <p className="flex min-h-11 items-center justify-center rounded-full bg-fondo text-sm font-semibold">Principal</p>
                ) : (
                  <button
                    type="button"
                    className={`${SMALL} btn-linea`}
                    aria-label={`Hacer principal la foto ${n}`}
                    onClick={() =>
                      change(
                        () => apiSend<Photo[]>('PUT', `upload.php?action=primary&id=${photo.id}`),
                        'Foto principal cambiada.',
                      )
                    }
                  >
                    Hacer principal
                  </button>
                )}
                <div className="flex flex-wrap justify-center gap-1">
                  <button
                    type="button"
                    className="btn btn-linea size-11 shrink-0 p-0"
                    aria-label={`Mover la foto ${n} antes`}
                    aria-disabled={first}
                    onClick={() => !first && move(index, -1)}
                  >
                    <span aria-hidden="true">←</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-linea size-11 shrink-0 p-0"
                    aria-label={`Mover la foto ${n} después`}
                    aria-disabled={last}
                    onClick={() => !last && move(index, 1)}
                  >
                    <span aria-hidden="true">→</span>
                  </button>
                  <button type="button" className={`${SMALL} text-rojo underline`} aria-label={`Eliminar la foto ${n}`} onClick={() => setDoomed(photo)}>
                    Eliminar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {doomed && (
        <ConfirmDialog
          title="¿Eliminar esta foto?"
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null)
            void change(() => apiSend<Photo[]>('DELETE', `upload.php?id=${doomed.id}`), 'Foto eliminada.')
          }}
        >
          <img src={uploadUrl(doomed.archivo)} alt="Foto que se va a eliminar" className="h-40 w-30 object-cover" />
          <p className="mt-3">No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
