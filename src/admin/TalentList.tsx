import { useState } from 'react'
import { Link } from 'react-router'
import Monograma from '../components/Monograma'
import { plano } from '../lib/filtros'
import { photosMainFirst, uploadUrl } from '../lib/media'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'
import ListStatus from './ListStatus'
import { apiSend } from '../lib/api'
import { ConfirmDialog, focusById, INPUT, MoveButtons, PAGE_TITLE_ID, PageTitle, SMALL, VisibleSwitch } from './ui'
import { useAdminList } from './useAdminList'

export default function TalentList() {
  const list = useAdminList<Talent>('talent.php')
  const categories = useResource<Category[]>('categories.php?admin=1')
  const [doomed, setDoomed] = useState<Talent | null>(null)
  const category = (id: number | null) => categories.data?.find((c) => c.id === id)?.nombre
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [featureError, setFeatureError] = useState('')
  const filtering = query.trim() !== '' || categoryFilter !== ''
  const shown = list.items.filter(
    (t) =>
      (!categoryFilter || String(t.categoria_id ?? 'ninguna') === categoryFilter) &&
      (!query.trim() || plano(`${t.nombre} ${t.codigo} ${t.ciudad}`).includes(plano(query.trim()))),
  )

  async function toggleFeatured(talent: Talent) {
    setFeatureError('')
    try {
      list.replace(await apiSend<Talent>('PUT', `talent.php?id=${talent.id}`, { destacado: !talent.destacado }))
    } catch (failure) {
      setFeatureError((failure as Error).message)
    }
  }

  return (
    <>
      <PageTitle
        actions={
          <>
            <Link to="/admin/importar" className="btn btn-linea">
              Importar Excel o CSV
            </Link>
            <Link to="/admin/talento/nuevo" className="btn btn-tinta">
              Nuevo perfil
            </Link>
          </>
        }
      >
        Perfiles
      </PageTitle>
      <ListStatus list={list}>
        {list.items.length === 0 && <p>Todavía no hay perfiles. Crea el primero con «Nuevo perfil».</p>}
        {list.items.length > 0 && (
          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_16rem]">
            <label className="block font-semibold">
              Buscar
              <input
                type="search"
                className={INPUT}
                placeholder="Nombre, código o ciudad"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="block font-semibold">
              Categoría
              <select className={INPUT} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">Todas</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nombre}
                  </option>
                ))}
                <option value="ninguna">Sin categoría</option>
              </select>
            </label>
            {filtering && (
              <p className="text-sm text-piedra sm:col-span-2" role="status">
                {shown.length} de {list.items.length} perfiles. Para cambiar el orden, quita la búsqueda y el filtro.
              </p>
            )}
          </div>
        )}
        {featureError && <p className="mb-3 font-semibold text-rojo" role="alert">{featureError}</p>}
        <ul className="grid gap-3">
          {shown.map((talent) => {
            const index = list.items.indexOf(talent)
            const photo = photosMainFirst(talent.fotos)[0]
            return (
              <li key={talent.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-white p-3">
                {photo ? (
                  <img src={uploadUrl(photo.archivo, 200)} alt="" className="h-20 w-15 object-cover" />
                ) : (
                  <Monograma nombre={talent.nombre} className="h-20 w-15" />
                )}
                <div className="min-w-40 flex-1">
                  <h2 className="nombre text-lg">{talent.nombre}</h2>
                  <p className="flex flex-wrap gap-x-4 text-sm text-piedra">
                    <span>{talent.codigo}</span>
                    <span>{category(talent.categoria_id) ?? 'Sin categoría'}</span>
                    {talent.destacado && <span className="font-semibold">★ Destacado en portada</span>}
                    {!talent.visible && <span className="font-semibold text-rojo">Oculto en la web</span>}
                    {talent.fotos.length === 0 && <span className="font-semibold text-rojo">Sin fotos</span>}
                  </p>
                </div>
                <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
                  <VisibleSwitch name={talent.nombre} checked={talent.visible} onToggle={() => list.toggle(talent)} />
                  <VisibleSwitch
                    name={talent.nombre}
                    checked={talent.destacado}
                    onToggle={() => void toggleFeatured(talent)}
                    label="Destacado"
                    description="Destacado en la portada"
                  />
                  {!filtering && (
                    <MoveButtons name={talent.nombre} index={index} total={list.items.length} onMove={(d) => list.move(index, d)} />
                  )}
                  <Link to={`/admin/talento/${talent.id}`} className={`${SMALL} btn-linea`} aria-label={`Editar ${talent.nombre}`}>
                    Editar
                  </Link>
                  <button
                    type="button"
                    className={`${SMALL} text-rojo underline`}
                    aria-label={`Eliminar ${talent.nombre}`}
                    onClick={() => setDoomed(talent)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </ListStatus>
      {doomed && (
        <ConfirmDialog
          title={`¿Eliminar a ${doomed.nombre}?`}
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null)
            void list.remove(doomed).then((done) => done && focusById(PAGE_TITLE_ID))
          }}
        >
          <p>Se borran sus datos y todas sus fotos. No se puede deshacer.</p>
          <p className="mt-2">Si solo quieres que no aparezca en la web, apaga su interruptor «Visible».</p>
        </ConfirmDialog>
      )}
    </>
  )
}
