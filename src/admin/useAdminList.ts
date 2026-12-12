import { useLayoutEffect, useRef, useState } from 'react'
import { apiSend } from '../lib/api'
import { useResource } from '../lib/useResource'

interface Item {
  id: number
  nombre: string
  visible: boolean
}

/** Lista administrable: ordenar, mostrar u ocultar y eliminar. */
export function useAdminList<T extends Item>(endpoint: string) {
  const { data, error: loadError, reload, update } = useResource<T[]>(`${endpoint}?admin=1`)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [saving, setSaving] = useState(false)
  const focused = useRef<HTMLElement | null>(null)

  // Al mover una fila el navegador puede quitarle el foco al botón: se devuelve.
  useLayoutEffect(() => {
    focused.current?.focus()
    focused.current = null
  }, [data])

  const items = data ?? []
  const replace = (item: T) => update((all) => all.map((other) => (other.id === item.id ? item : other)))

  async function run(action: () => Promise<void>) {
    setError('')
    try {
      await action()
    } catch (failure) {
      setError((failure as Error).message)
    }
  }

  async function move(index: number, delta: -1 | 1) {
    if (saving) return
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    focused.current = document.activeElement as HTMLElement | null
    update(() => next)
    setSaving(true)
    setAnnouncement(`${item.nombre}: posición ${index + delta + 1} de ${next.length}.`)
    await run(async () => {
      try {
        await apiSend('PUT', `${endpoint}?action=reorder`, { ids: next.map((i) => i.id) })
      } catch (failure) {
        update(() => items)
        setAnnouncement('')
        throw failure
      }
    })
    setSaving(false)
  }

  const toggle = (item: T) =>
    run(async () => {
      replace(await apiSend<T>('PUT', `${endpoint}?id=${item.id}`, { visible: !item.visible }))
      setAnnouncement(`${item.nombre}: ${item.visible ? 'oculto' : 'visible'}.`)
    })

  const remove = (item: T) =>
    run(async () => {
      await apiSend('DELETE', `${endpoint}?id=${item.id}`)
      update((all) => all.filter((other) => other.id !== item.id))
      setAnnouncement(`${item.nombre}: eliminado.`)
    })

  return {
    items,
    loading: data === null && !loadError,
    loadError,
    reload,
    error,
    announcement,
    move,
    toggle,
    remove,
    replace,
    add: (item: T) => update((all) => [...all, item]),
  }
}
