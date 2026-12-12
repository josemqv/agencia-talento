import { useState, type FormEvent } from 'react'
import { apiSend } from '../lib/api'
import type { Category } from '../lib/types'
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
  useFocusNext,
  VisibleSwitch,
} from './ui'
import { useAdminList } from './useAdminList'

export default function Categories() {
  const list = useAdminList<Category>('categories.php')
  const [nombre, setNombre] = useState('')
  const [editing, setEditing] = useState<{ id: number; nombre: string } | null>(null)
  const [error, setError] = useState('')
  const [doomed, setDoomed] = useState<Category | null>(null)
  const focusNext = useFocusNext()

  function stopEditing() {
    focusNext(`renombrar-${editing!.id}`)
    setEditing(null)
  }

  async function submit(event: FormEvent, action: () => Promise<void>) {
    event.preventDefault()
    setError('')
    try {
      await action()
    } catch (failure) {
      setError((failure as Error).message)
    }
  }

  const create = (event: FormEvent) =>
    submit(event, async () => {
      list.add(await apiSend<Category>('POST', 'categories.php', { nombre }))
      setNombre('')
    })

  const rename = (event: FormEvent) =>
    submit(event, async () => {
      list.replace(await apiSend<Category>('PUT', `categories.php?id=${editing!.id}`, { nombre: editing!.nombre }))
      stopEditing()
    })

  return (
    <>
      <PageTitle>Categorías</PageTitle>
      <p className="mb-4 max-w-prose">
        Son los filtros del catálogo. Si ocultas una, desaparece su filtro pero sus perfiles se siguen viendo.
      </p>
      <form onSubmit={create} className={`${PANEL} mb-4 flex flex-wrap items-end gap-3`}>
        <div className="min-w-52 flex-1">
          <TextField label="Nueva categoría" value={nombre} onChange={setNombre} required maxLength={80} />
        </div>
        <button type="submit" className="btn btn-cobalto">
          Añadir categoría
        </button>
      </form>
      <ErrorMessage>{error}</ErrorMessage>

      <ListStatus list={list}>
        {list.items.length === 0 && <p>Todavía no hay categorías.</p>}
        <ul className="grid gap-3">
          {list.items.map((category, index) => (
            <li key={category.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-3">
              {editing?.id === category.id ? (
                <form onSubmit={rename} className="flex w-full flex-wrap items-end gap-3">
                  <div className="min-w-52 flex-1">
                    <TextField
                      label="Nombre de la categoría"
                      value={editing.nombre}
                      onChange={(value) => setEditing({ id: category.id, nombre: value })}
                      required
                      maxLength={80}
                      autoFocus
                    />
                  </div>
                  <button type="submit" className="btn btn-cobalto">
                    Guardar nombre
                  </button>
                  <button type="button" className="btn btn-linea" onClick={stopEditing}>
                    Cancelar
                  </button>
                </form>
              ) : (
                <>
                  <h2 className="nombre min-w-40 flex-1 text-lg">{category.nombre}</h2>
                  <VisibleSwitch name={category.nombre} checked={category.visible} onToggle={() => list.toggle(category)} />
                  <MoveButtons name={category.nombre} index={index} total={list.items.length} onMove={(d) => list.move(index, d)} />
                  <button
                    id={`renombrar-${category.id}`}
                    type="button"
                    className={`${SMALL} btn-linea`}
                    aria-label={`Renombrar ${category.nombre}`}
                    onClick={() => setEditing({ id: category.id, nombre: category.nombre })}
                  >
                    Renombrar
                  </button>
                  <button
                    type="button"
                    className={`${SMALL} text-rojo underline`}
                    aria-label={`Eliminar ${category.nombre}`}
                    onClick={() => setDoomed(category)}
                  >
                    Eliminar
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      </ListStatus>
      {doomed && (
        <ConfirmDialog
          title={`¿Eliminar la categoría ${doomed.nombre}?`}
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null)
            void list.remove(doomed).then((done) => done && focusById(PAGE_TITLE_ID))
          }}
        >
          <p>No se puede deshacer. Solo se puede eliminar si ningún perfil la usa.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
