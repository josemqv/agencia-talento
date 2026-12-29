import { useState } from 'react'
import { Link } from 'react-router'
import { apiGet, apiSend } from '../lib/api'
import { checkProfiles, decodeText, objectRows, parseCsv, readXlsx, SheetError, sheetRows, type SheetProfile, type SheetRow } from '../lib/hoja'
import { plano } from '../lib/filtros'
import type { Category, Talent } from '../lib/types'
import { ErrorMessage, PageTitle, PANEL, Success } from './ui'
import { useUnsavedWarning } from './unsaved'
import { imageProblem, uploadImage } from './upload'

interface Plan {
  file: string
  profiles: SheetProfile[]
  /** Por código, en minúsculas. */
  existing: Map<string, Talent>
  newCategories: string[]
  unknown: string[]
}

/** Como compara la base: sin distinguir mayúsculas ni tildes ("Bilingue" es "Bilingüe"). */
const clave = plano

async function readRows(file: File): Promise<{ rows: SheetRow[]; unknown: string[] }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const name = file.name.toLowerCase()
  if (name.endsWith('.json')) {
    let data: unknown
    try {
      data = JSON.parse(decodeText(bytes))
    } catch {
      throw new SheetError('El archivo JSON no es válido.')
    }
    if (!Array.isArray(data)) throw new SheetError('El JSON debe ser una lista de perfiles.')
    return { rows: objectRows(data), unknown: [] }
  }
  if (name.endsWith('.xlsx')) return sheetRows(await readXlsx(bytes))
  if (name.endsWith('.csv') || name.endsWith('.txt')) return sheetRows(parseCsv(decodeText(bytes)))
  throw new SheetError('Elige un archivo .xlsx, .csv o .json. Los .xls antiguos: guárdalos antes como .xlsx desde Excel.')
}

/** Lo que se envía a la API para un perfil de la hoja. Las celdas vacías no borran datos existentes. */
function body(profile: SheetProfile, categoryId: number | null, creating: boolean) {
  const { codigo, categoria: _categoria, telefono, email, fotos_url: _fotos, ...rest } = profile
  const fields: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rest)) {
    if (creating || (value !== '' && value !== null)) fields[key] = value
  }
  if (categoryId !== null || creating) fields.categoria_id = categoryId
  const contacto: Record<string, string> = {}
  if (creating || telefono) contacto.telefono = telefono
  if (creating || email) contacto.email = email
  return { ...(creating ? { codigo } : {}), ...fields, ...(Object.keys(contacto).length ? { contacto } : {}) }
}

/** Descarga una foto externa y la sube como si se eligiera a mano. */
async function importPhoto(url: string, talentId: number): Promise<boolean> {
  try {
    const response = await fetch(url, { headers: { Accept: 'image/webp,image/jpeg,image/png' } })
    if (!response.ok) return false
    const blob = await response.blob()
    const file = new File([blob], `foto.${blob.type.split('/')[1] ?? 'jpg'}`, { type: blob.type })
    if (imageProblem(file)) return false
    await uploadImage('talent', file, talentId)
    return true
  } catch {
    return false
  }
}

export default function Importer() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  useUnsavedWarning(busy)

  async function choose(file: File) {
    setPlan(null)
    setErrors([])
    setFailure('')
    setResult('')
    setProblems([])
    setBusy(true)
    try {
      const { rows, unknown } = await readRows(file)
      if (rows.length === 0) throw new SheetError('La hoja no tiene filas con datos.')
      const checked = checkProfiles(rows)
      if (checked.errors.length) {
        setErrors(checked.errors)
      } else {
        const [talent, categories] = await Promise.all([
          apiGet<Talent[]>('talent.php?admin=1'),
          apiGet<Category[]>('categories.php?admin=1'),
        ])
        const known = new Set(categories.map((c) => clave(c.nombre)))
        const nuevas = new Map<string, string>()
        for (const { categoria } of checked.profiles) {
          const key = clave(categoria)
          if (key && !known.has(key) && !nuevas.has(key)) nuevas.set(key, categoria.trim())
        }
        const newCategories = [...nuevas.values()]
        setPlan({
          file: file.name,
          profiles: checked.profiles,
          existing: new Map(talent.map((t) => [clave(t.codigo), t])),
          newCategories,
          unknown,
        })
      }
    } catch (error) {
      setFailure((error as Error).message)
    }
    setBusy(false)
  }

  async function run(current: Plan) {
    if (busy) return
    setBusy(true)
    setFailure('')
    const issues: string[] = []
    let created = 0
    let updated = 0
    let photos = 0
    try {
      const categories = await apiGet<Category[]>('categories.php?admin=1')
      const byName = new Map(categories.map((c) => [clave(c.nombre), c.id]))
      for (const name of current.newCategories) {
        if (byName.has(clave(name))) continue
        const category = await apiSend<Category>('POST', 'categories.php', { nombre: name })
        byName.set(clave(name), category.id)
      }
      for (const [i, profile] of current.profiles.entries()) {
        setProgress(`Guardando ${i + 1} de ${current.profiles.length}: ${profile.nombre}…`)
        const categoryId = profile.categoria ? (byName.get(clave(profile.categoria)) ?? null) : null
        const before = current.existing.get(clave(profile.codigo))
        try {
          const saved = before
            ? await apiSend<Talent>('PUT', `talent.php?id=${before.id}`, body(profile, categoryId, false))
            : await apiSend<Talent>('POST', 'talent.php', body(profile, categoryId, true))
          if (before) updated++
          else created++
          // Las fotos por dirección solo se añaden a perfiles que aún no tienen ninguna.
          if (saved.fotos.length === 0 && profile.fotos_url.length) {
            let ok = 0
            for (const url of profile.fotos_url) {
              setProgress(`${profile.nombre}: foto ${ok + 1} de ${profile.fotos_url.length}…`)
              if (await importPhoto(url, saved.id)) ok++
            }
            photos += ok
            if (ok < profile.fotos_url.length) {
              issues.push(`${profile.codigo}: ${profile.fotos_url.length - ok} foto(s) no se pudieron descargar; súbelas desde su perfil.`)
            }
          }
        } catch (error) {
          issues.push(`${profile.codigo}: ${(error as Error).message}`)
        }
      }
      setResult(`Listo: ${created} perfiles nuevos, ${updated} actualizados y ${photos} fotos añadidas.`)
      setPlan(null)
    } catch (error) {
      setFailure((error as Error).message)
    }
    setProblems(issues)
    setProgress('')
    setBusy(false)
  }

  const nuevos = plan ? plan.profiles.filter((p) => !plan.existing.has(clave(p.codigo))).length : 0

  return (
    <>
      <PageTitle>Importar perfiles</PageTitle>
      <div className="grid gap-4">
        <section className={`${PANEL} grid gap-3 justify-items-start`}>
          <p>
            Sube una hoja de Excel (<strong>.xlsx</strong>), un <strong>.csv</strong> o un <strong>.json</strong> con una fila
            por persona. Los perfiles con un <strong>código</strong> que ya existe se actualizan (las celdas vacías no borran
            nada); los demás se crean.
          </p>
          <p className="text-sm text-piedra">
            Columnas reconocidas: codigo y nombre (obligatorias), categoria, genero, ciudad, provincia, estatura (en cm), talla,
            medidas, calzado, ojos, cabello, idiomas, especialidades, experiencia, descripcion, tarifa, viaja, destacado y visible
            (sí o no), telefono y email (privados) y fotos_url (direcciones https:// separadas por espacios).
          </p>
          <label className="btn btn-tinta cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-tinta">
            Elegir archivo
            <input
              type="file"
              className="sr-only"
              accept=".xlsx,.csv,.json,.txt"
              aria-disabled={busy}
              onClick={(event) => busy && event.preventDefault()}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file && !busy) void choose(file)
              }}
            />
          </label>
          <ErrorMessage>{failure}</ErrorMessage>
        </section>

        {errors.length > 0 && (
          <section className={`${PANEL} grid gap-2`} role="alert">
            <h2 className="nombre text-xl text-rojo">Corrige la hoja y vuelve a subirla</h2>
            <ul className="list-disc pl-5 text-sm">
              {errors.slice(0, 50).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
            {errors.length > 50 && <p className="text-sm">Y {errors.length - 50} errores más.</p>}
          </section>
        )}

        {plan && (
          <section className={`${PANEL} grid gap-3 justify-items-start`}>
            <h2 className="nombre text-xl">{plan.file}</h2>
            <ul className="list-disc pl-5">
              <li>{nuevos} perfiles nuevos</li>
              <li>{plan.profiles.length - nuevos} perfiles que ya existen y se actualizarán</li>
              {plan.newCategories.length > 0 && <li>Categorías nuevas: {plan.newCategories.join(', ')}</li>}
              {plan.unknown.length > 0 && <li className="text-piedra">Columnas que se ignoran: {plan.unknown.join(', ')}</li>}
            </ul>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-tinta" aria-disabled={busy} onClick={() => void run(plan)}>
                Importar {plan.profiles.length} perfiles
              </button>
              <button type="button" className="btn btn-linea" aria-disabled={busy} onClick={() => !busy && setPlan(null)}>
                Cancelar
              </button>
            </div>
          </section>
        )}

        {progress && (
          <p role="status" className="font-semibold">
            {progress} No cierres esta página.
          </p>
        )}
        <Success>{result}</Success>
        {problems.length > 0 && (
          <section className={`${PANEL} grid gap-2`}>
            <h2 className="nombre text-xl">Revisa estos perfiles</h2>
            <ul className="list-disc pl-5 text-sm">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </section>
        )}
        {result && (
          <Link to="/admin" className="btn btn-linea justify-self-start">
            Ver los perfiles
          </Link>
        )}
      </div>
    </>
  )
}
