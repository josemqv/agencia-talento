import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ErrorState, Loading } from '../components/States'
import { apiSend } from '../lib/api'
import type { Category, Talent } from '../lib/types'
import { useResource } from '../lib/useResource'
import PhotoManager from './PhotoManager'
import { useUnsavedWarning } from './unsaved'
import { Checkbox, ErrorMessage, Field, INPUT, PageTitle, PANEL, Success, TextArea, TextField } from './ui'

const initial = (t?: Talent) => ({
  codigo: t?.codigo ?? '',
  nombre: t?.nombre ?? '',
  categoria_id: t?.categoria_id?.toString() ?? '',
  ciudad: t?.ciudad ?? '',
  estatura: t?.estatura?.toString() ?? '',
  provincia: t?.provincia ?? '',
  idiomas: t?.idiomas ?? '',
  medidas: t?.medidas ?? '',
  genero: t?.genero ?? '',
  talla: t?.talla ?? '',
  calzado: t?.calzado ?? '',
  ojos: t?.ojos ?? '',
  cabello: t?.cabello ?? '',
  especialidades: t?.especialidades ?? '',
  experiencia: t?.experiencia ?? '',
  viaja: t?.viaja ?? false,
  destacado: t?.destacado ?? false,
  descripcion: t?.descripcion ?? '',
  tarifa: t?.tarifa ?? '',
  visible: t?.visible ?? true,
  telefono: t?.contacto?.telefono ?? '',
  email: t?.contacto?.email ?? '',
})

function Form({ talent, categories }: { talent?: Talent; categories: Category[] }) {
  const [values, setValues] = useState(() => initial(talent))
  const [baseline, setBaseline] = useState(() => JSON.stringify(values))
  useUnsavedWarning(JSON.stringify(values) !== baseline)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  type Values = typeof values
  const set = <K extends keyof Values>(key: K) => (value: Values[K]) => {
    setSaved('')
    setValues((previous) => ({ ...previous, [key]: value }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setSaved('')
    setBusy(true)
    const { codigo, telefono, email, categoria_id, estatura, ...rest } = values
    const data = {
      ...rest,
      categoria_id: categoria_id ? Number(categoria_id) : null,
      estatura: estatura ? Number(estatura) : null,
      contacto: { telefono, email },
    }
    try {
      if (talent) {
        await apiSend('PUT', `talent.php?id=${talent.id}`, data)
        setBaseline(JSON.stringify(values))
        setSaved('Cambios guardados.')
      } else {
        const created = await apiSend<Talent>('POST', 'talent.php', { codigo, ...data })
        setBaseline(JSON.stringify(values))
        navigate(`/admin/talento/${created.id}`, { state: { created: true } })
      }
    } catch (failure) {
      setError((failure as Error).message)
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <fieldset className={`${PANEL} grid gap-4 sm:grid-cols-2`}>
        <legend className="sr-only">Datos que se ven en la web</legend>
        <TextField
          label="Código"
          hint={talent ? 'No se puede cambiar.' : 'Único, por ejemplo ED-01. Solo letras, números, guion y guion bajo.'}
          value={values.codigo}
          onChange={set('codigo')}
          readOnly={!!talent}
          required
          maxLength={40}
          pattern="[A-Za-z0-9_\-]+"
        />
        <TextField label="Nombre" value={values.nombre} onChange={set('nombre')} required maxLength={120} />
        <Field label="Categoría">
          {(field) => (
            <select {...field} className={INPUT} value={values.categoria_id} onChange={(e) => set('categoria_id')(e.target.value)}>
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.visible ? c.nombre : `${c.nombre} (oculta)`}
                </option>
              ))}
            </select>
          )}
        </Field>
        <TextField label="Ciudad" value={values.ciudad} onChange={set('ciudad')} maxLength={80} />
        <TextField
          label="Estatura (cm)"
          type="number"
          inputMode="numeric"
          min={50}
          max={250}
          step={1}
          value={values.estatura}
          onChange={set('estatura')}
        />
        <TextField label="Provincia" value={values.provincia} onChange={set('provincia')} maxLength={40} />
        <TextField label="Idiomas" hint="Separados por comas: Español, Inglés." value={values.idiomas} onChange={set('idiomas')} maxLength={120} />
        <Field label="Género">
          {(field) => (
            <select {...field} className={INPUT} value={values.genero} onChange={(e) => set('genero')(e.target.value)}>
              <option value="">Sin indicar</option>
              {['Femenino', 'Masculino', 'No binario'].map((g) => (
                <option key={g}>{g}</option>
              ))}
              {values.genero && !['Femenino', 'Masculino', 'No binario'].includes(values.genero) && <option>{values.genero}</option>}
            </select>
          )}
        </Field>
        <TextField label="Medidas" hint="Por ejemplo 84-62-90." value={values.medidas} onChange={set('medidas')} maxLength={80} />
        <TextField label="Talla" value={values.talla} onChange={set('talla')} maxLength={20} />
        <TextField label="Calzado" value={values.calzado} onChange={set('calzado')} maxLength={20} />
        <TextField label="Ojos" value={values.ojos} onChange={set('ojos')} maxLength={40} />
        <TextField label="Cabello" value={values.cabello} onChange={set('cabello')} maxLength={40} />
        <div className="sm:col-span-2">
          <TextField
            label="Especialidades"
            hint="Separadas por comas: Pasarela, Protocolo, Stands. Sirven para el filtro del catálogo."
            value={values.especialidades}
            onChange={set('especialidades')}
            maxLength={255}
          />
        </div>
        <TextField
          label="Tarifa"
          hint="Solo se ve en la web si activas las tarifas en Ajustes."
          value={values.tarifa}
          onChange={set('tarifa')}
          maxLength={80}
        />
        <div className="sm:col-span-2">
          <TextArea label="Descripción" value={values.descripcion} onChange={set('descripcion')} maxLength={5000} />
        </div>
        <div className="sm:col-span-2">
          <TextArea label="Experiencia" value={values.experiencia} onChange={set('experiencia')} maxLength={5000} rows={3} />
        </div>
        <Checkbox label="Visible en la web" checked={values.visible} onChange={set('visible')} />
        <Checkbox label="Destacado en la portada" checked={values.destacado} onChange={set('destacado')} />
        <Checkbox label="Disponible para viajar" checked={values.viaja} onChange={set('viaja')} />
      </fieldset>

      <fieldset className={`${PANEL} grid gap-4 sm:grid-cols-2`}>
        <legend className="sr-only">Contacto privado</legend>
        <div className="sm:col-span-2">
          <h2 className="nombre text-xl" aria-hidden="true">
            Contacto privado
          </h2>
          <p className="text-sm text-piedra">Solo lo ves tú en este panel. Nunca se muestra en la web.</p>
        </div>
        <TextField label="Teléfono privado" type="tel" value={values.telefono} onChange={set('telefono')} maxLength={40} autoComplete="off" />
        <TextField label="Correo privado" type="email" value={values.email} onChange={set('email')} maxLength={190} autoComplete="off" />
      </fieldset>

      <ErrorMessage>{error}</ErrorMessage>
      <Success>{saved}</Success>
      <div>
        <button type="submit" className="btn btn-tinta w-full sm:w-auto" aria-disabled={busy}>
          {busy ? 'Guardando…' : talent ? 'Guardar cambios' : 'Crear perfil'}
        </button>
      </div>
    </form>
  )
}

function Editor({ id }: { id?: string }) {
  const talents = useResource<Talent[]>('talent.php?admin=1')
  const categories = useResource<Category[]>('categories.php?admin=1')
  const created = (useLocation().state as { created?: boolean } | null)?.created
  const talent = talents.data?.find((t) => String(t.id) === id)

  const failed = (id && talents.error) || categories.error
  if (failed) {
    return (
      <ErrorState
        message={failed.message}
        onRetry={() => {
          talents.reload()
          categories.reload()
        }}
      />
    )
  }
  if (!categories.data || (id && !talents.data)) return <Loading />

  return (
    <>
      <Link to="/admin" className="enlace inline-flex min-h-11 items-center">
        Volver a la lista
      </Link>
      {id && !talent ? (
        <p>Ese perfil ya no existe.</p>
      ) : (
        <>
          <PageTitle>{talent ? talent.nombre : 'Nuevo perfil'}</PageTitle>
          {talent ? (
            <div className="grid gap-4">
              <Success>{created && 'Perfil creado. Ahora añade sus fotos.'}</Success>
              <PhotoManager talentId={talent.id} name={talent.nombre} initial={talent.fotos} />
              <Form talent={talent} categories={categories.data} />
            </div>
          ) : (
            <div className="grid gap-4">
              <p>Primero guarda el perfil; después podrás subir sus fotos.</p>
              <Form categories={categories.data} />
            </div>
          )}
        </>
      )}
    </>
  )
}

export default function TalentForm() {
  const { id } = useParams()
  return <Editor key={id ?? 'nuevo'} id={id} />
}
