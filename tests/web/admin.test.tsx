import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { resetApi } from '../../src/lib/api'
import { ana, categories, luis, services, settings } from './fixtures'
import { mockApi, reply } from './mockApi'

beforeEach(resetApi)
afterEach(() => vi.unstubAllGlobals())

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )

const session = (csrf = 'token-1', authenticated = true, needs_setup = false) => ({ authenticated, needs_setup, csrf })
const adminAna = { ...ana, tarifa: '', contacto: { telefono: '222', email: 'ana@privado.mx' } }
const adminLuis = { ...luis, tarifa: '', contacto: { telefono: '', email: '' } }
const base = {
  'GET auth.php': session(),
  'GET talent.php?admin=1': [adminAna, adminLuis],
  'GET categories.php?admin=1': categories,
  'GET services.php?admin=1': services,
  'GET settings.php': settings,
}

const user = () => userEvent.setup()
const field = (label: RegExp | string) => screen.getByLabelText(label)
const names = () => screen.getAllByRole('listitem').flatMap((li) => within(li).queryByRole('heading')?.textContent ?? [])

describe('acceso', () => {
  it('sin sesión muestra el acceso y al entrar usa el token', async () => {
    const api = mockApi({
      ...base,
      'GET auth.php': session('antes', false),
      'POST auth.php?action=login': session('despues'),
    })
    at('/admin')
    const u = user()
    await u.type(await screen.findByLabelText('Usuario'), 'ana')
    await u.type(field('Contraseña'), 'secreto-largo')
    await u.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Perfiles' })).toBeInTheDocument()
    const login = api.find('POST', 'auth.php?action=login')[0]
    expect(login.headers['x-csrf-token']).toBe('antes')
    expect(login.body).toEqual({ usuario: 'ana', password: 'secreto-largo' })
  })

  it('credenciales erróneas: muestra el error y sigue en el acceso', async () => {
    mockApi({
      'GET auth.php': session('a', false),
      'POST auth.php?action=login': reply(401, { error: 'Usuario o contraseña incorrectos.' }),
    })
    at('/admin')
    const u = user()
    await u.type(await screen.findByLabelText('Usuario'), 'ana')
    await u.type(field('Contraseña'), 'mala')
    await u.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.')
    expect(field('Usuario')).toHaveValue('ana')
  })

  it('sin administradores muestra la instalación y crea el primero', async () => {
    const api = mockApi({
      ...base,
      'GET auth.php': session('t0', false, true),
      'POST auth.php?action=setup': reply(201, session('t1')),
    })
    at('/admin')
    const u = user()
    await u.type(await screen.findByLabelText('Llave de instalación'), 'llave')
    await u.type(field('Usuario'), 'duena')
    await u.type(field('Contraseña'), 'contrasena-larga')
    await u.type(field('Repite la contraseña'), 'contrasena-larga')
    await u.click(screen.getByRole('button', { name: 'Crear administrador' }))
    expect(await screen.findByRole('heading', { name: 'Perfiles' })).toBeInTheDocument()
    const setup = api.find('POST', 'auth.php?action=setup')[0]
    expect(setup.headers['x-csrf-token']).toBe('t0')
    expect(setup.body).toEqual({ setup_key: 'llave', usuario: 'duena', password: 'contrasena-larga' })
  })

  it('un 401 vuelve al acceso sin perder lo escrito', async () => {
    let expired = true
    const api = mockApi({
      ...base,
      'POST talent.php': () =>
        expired ? reply(401, { error: 'Inicia sesión.' }) : reply(201, { ...adminAna, id: 3 }),
      'POST auth.php?action=login': session('token-3'),
    })
    at('/admin/talento/nuevo')
    const u = user()
    await u.type(await screen.findByLabelText(/^Código/), 'ED-9')
    await u.type(field(/^Nombre/), 'Rosa Gil')
    api.routes['GET auth.php'] = session('token-2', false)
    await u.click(screen.getByRole('button', { name: 'Crear perfil' }))

    await u.type(await screen.findByLabelText('Usuario'), 'ana')
    expect(screen.getByText(/tu sesión terminó/i)).toBeInTheDocument()
    await u.type(field('Contraseña'), 'secreto-largo')
    expired = false
    await u.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(api.find('POST', 'auth.php?action=login')[0].headers['x-csrf-token']).toBe('token-2')
    await waitFor(() => expect(screen.queryByLabelText('Usuario')).not.toBeInTheDocument())
    expect(field(/^Nombre/)).toHaveValue('Rosa Gil')
    expect(field(/^Nombre/)).toBeVisible()
  })

  it('si el token caducó (403) pide uno nuevo y reintenta', async () => {
    const api = mockApi({
      ...base,
      'PUT talent.php?id=1': (call: { headers: Record<string, string> }) =>
        call.headers['x-csrf-token'] === 'nuevo' ? adminAna : reply(403, { error: 'Token no válido.' }),
    })
    at('/admin')
    const u = user()
    const toggle = await screen.findByRole('switch', { name: 'Visible en la web: Ana Mora' })
    api.routes['GET auth.php'] = session('nuevo')
    await u.click(toggle)
    await waitFor(() => expect(api.find('PUT', 'talent.php?id=1')).toHaveLength(2))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cerrar sesión vuelve al acceso', async () => {
    mockApi({ ...base, 'POST auth.php?action=logout': session('z', false) })
    at('/admin')
    await user().click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByLabelText('Usuario')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Perfiles' })).not.toBeInTheDocument()
  })
})

describe('lista de perfiles', () => {
  it('eliminar exige confirmar', async () => {
    const api = mockApi({ ...base, 'DELETE talent.php?id=1': { ok: true } })
    at('/admin')
    const u = user()
    await u.click(await screen.findByRole('button', { name: 'Eliminar Ana Mora' }))
    const dialog = screen.getByRole('dialog')
    expect(api.find('DELETE', 'talent.php?id=1')).toHaveLength(0)
    await u.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.find('DELETE', 'talent.php?id=1')).toHaveLength(0)

    await u.click(screen.getByRole('button', { name: 'Eliminar Ana Mora' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ana Mora' })).not.toBeInTheDocument())
    expect(api.find('DELETE', 'talent.php?id=1')[0].headers['x-csrf-token']).toBe('token-1')
  })

  it('ordena con los botones subir y bajar, conservando el foco', async () => {
    const api = mockApi({ ...base, 'PUT talent.php?action=reorder': { ok: true } })
    at('/admin')
    const u = user()
    const down = await screen.findByRole('button', { name: 'Bajar Ana Mora' })
    expect(screen.getByRole('button', { name: 'Subir Ana Mora' })).toHaveAttribute('aria-disabled', 'true')
    down.focus()
    await u.keyboard('{Enter}')
    expect(names()).toEqual(['Luis Paz', 'Ana Mora'])
    expect(api.find('PUT', 'talent.php?action=reorder')[0].body).toEqual({ ids: [2, 1] })
    expect(down).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Ana Mora: posición 2 de 2.')
  })

  it('si no se puede guardar el orden, lo deja como estaba y lo dice', async () => {
    mockApi({ ...base, 'PUT talent.php?action=reorder': reply(500, { error: 'Error interno del servidor.' }) })
    at('/admin')
    await user().click(await screen.findByRole('button', { name: 'Bajar Ana Mora' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor.')
    expect(names()).toEqual(['Ana Mora', 'Luis Paz'])
  })

  it('oculta con el interruptor', async () => {
    const api = mockApi({ ...base, 'PUT talent.php?id=1': { ...adminAna, visible: false } })
    at('/admin')
    const toggle = await screen.findByRole('switch', { name: 'Visible en la web: Ana Mora' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user().click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
    expect(api.find('PUT', 'talent.php?id=1')[0].body).toEqual({ visible: false })
  })
})

describe('formulario de perfil', () => {
  it('crea un perfil con contacto privado y pasa a las fotos', async () => {
    const created = { ...adminAna, id: 3, codigo: 'ED-9', nombre: 'Rosa Gil', fotos: [] }
    const api = mockApi({ ...base, 'POST talent.php': reply(201, created) })
    at('/admin/talento/nuevo')
    const u = user()
    await u.type(await screen.findByLabelText(/^Código/), 'ED-9')
    await u.type(field(/^Nombre/), 'Rosa Gil')
    await u.selectOptions(field('Categoría'), 'Modelos')
    await u.type(field(/^Estatura/), '170')
    await u.type(field('Teléfono privado'), '555')
    api.routes['GET talent.php?admin=1'] = [adminAna, created]
    await u.click(screen.getByRole('button', { name: 'Crear perfil' }))

    expect(await screen.findByRole('heading', { name: 'Fotos' })).toBeInTheDocument()
    expect(await screen.findByText(/perfil creado/i)).toBeInTheDocument()
    expect(api.find('POST', 'talent.php')[0].body).toEqual({
      codigo: 'ED-9',
      nombre: 'Rosa Gil',
      categoria_id: 2,
      ciudad: '',
      estatura: 170,
      provincia: '',
      idiomas: '',
      medidas: '',
      genero: '',
      talla: '',
      calzado: '',
      ojos: '',
      cabello: '',
      especialidades: '',
      experiencia: '',
      viaja: false,
      destacado: false,
      descripcion: '',
      tarifa: '',
      visible: true,
      contacto: { telefono: '555', email: '' },
    })
  })

  it('al editar no envía el código y muestra el error de la API sin borrar lo escrito', async () => {
    const api = mockApi({ ...base, 'PUT talent.php?id=1': reply(422, { error: 'El correo no es válido.' }) })
    at('/admin/talento/1')
    const u = user()
    const name = await screen.findByLabelText(/^Nombre/)
    expect(field(/^Código/)).toHaveAttribute('readonly')
    expect(field('Correo privado')).toHaveValue('ana@privado.mx')
    await u.clear(name)
    await u.type(name, 'Ana Sofía')
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('El correo no es válido.')
    expect(name).toHaveValue('Ana Sofía')
    expect(api.find('PUT', 'talent.php?id=1')[0].body).not.toHaveProperty('codigo')
  })
})

describe('fotos', () => {
  const [first, second] = ana.fotos

  it('sube varias fotos, una por petición', async () => {
    const api = mockApi({ ...base, 'POST upload.php': reply(201, ana.fotos) })
    at('/admin/talento/2')
    const input = await screen.findByLabelText('Añadir fotos')
    await user().upload(input, [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.png', { type: 'image/png' }),
    ])
    await waitFor(() => expect(api.find('POST', 'upload.php')).toHaveLength(2))
    const form = api.find('POST', 'upload.php')[0].body as FormData
    expect(form.get('target')).toBe('talent')
    expect(form.get('id')).toBe('2')
    expect((form.get('files[]') as File).name).toBe('a.jpg')
    expect(api.find('POST', 'upload.php')[0].headers['x-csrf-token']).toBe('token-1')
    expect(api.find('POST', 'upload.php')[0].headers['content-type']).toBeUndefined()
    expect(await screen.findByRole('button', { name: 'Eliminar la foto 2' })).toBeInTheDocument()
  })

  it('sube las fotos que se arrastran desde el equipo y descarta lo que no es imagen', async () => {
    const api = mockApi({ ...base, 'POST upload.php': reply(201, ana.fotos) })
    at('/admin/talento/2')
    const section = (await screen.findByRole('heading', { name: 'Fotos' })).closest('section')!
    const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' }), new File(['t'], 'notas.txt', { type: 'text/plain' })]
    fireEvent.drop(section, { dataTransfer: { types: ['Files'], files } })
    await waitFor(() => expect(api.find('POST', 'upload.php')).toHaveLength(1))
    expect(((api.find('POST', 'upload.php')[0].body as FormData).get('files[]') as File).name).toBe('a.jpg')
    expect(await screen.findByRole('alert')).toHaveTextContent('Un archivo no es JPG, PNG o WebP.')
  })

  it('al soltar una miniatura sobre otra, cambia el orden', async () => {
    const api = mockApi({ ...base, 'PUT upload.php?action=order': [second, first] })
    at('/admin/talento/1')
    const items = (await screen.findAllByRole('img', { name: /^Foto \d de/ })).map((img) => img.closest('li')!)
    fireEvent.dragStart(items[1], { dataTransfer: { effectAllowed: '', setData() {} } })
    fireEvent.drop(items[0], { dataTransfer: { types: [] } })
    await waitFor(() => expect(api.find('PUT', 'upload.php?action=order')).toHaveLength(1))
    expect(api.find('PUT', 'upload.php?action=order')[0].body).toEqual({ talent_id: 1, ids: [second.id, first.id] })
  })

  it('no envía un archivo demasiado grande y explica por qué', async () => {
    const api = mockApi(base)
    at('/admin/talento/2')
    const big = new File(['x'], 'enorme.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 })
    await user().upload(await screen.findByLabelText('Añadir fotos'), big)
    expect(await screen.findByRole('alert')).toHaveTextContent('enorme.jpg: pesa más de 8 MB.')
    expect(api.find('POST', 'upload.php')).toHaveLength(0)
  })

  it('elige la principal, reordena y elimina con confirmación', async () => {
    const api = mockApi({
      ...base,
      'PUT upload.php?action=primary&id=11': [
        { ...first, principal: false },
        { ...second, principal: true },
      ],
      'PUT upload.php?action=order': [
        { ...second, orden: 1 },
        { ...first, orden: 2 },
      ],
      'DELETE upload.php?id=11': [first],
    })
    at('/admin/talento/1')
    const u = user()
    await u.click(await screen.findByRole('button', { name: 'Hacer principal la foto 2' }))
    await waitFor(() => expect(api.find('PUT', 'upload.php?action=primary&id=11')).toHaveLength(1))
    await u.click(screen.getByRole('button', { name: 'Mover la foto 2 antes' }))
    await waitFor(() =>
      expect(api.find('PUT', 'upload.php?action=order')[0]?.body).toEqual({ talent_id: 1, ids: [11, 10] }),
    )
    await u.click(await screen.findByRole('button', { name: 'Eliminar la foto 1' }))
    expect(api.find('DELETE', 'upload.php?id=11')).toHaveLength(0)
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(api.find('DELETE', 'upload.php?id=11')).toHaveLength(1))
  })
})

describe('servicios, categorías, ajustes y contraseña', () => {
  it('crea un servicio y después permite subir su imagen', async () => {
    const created = { id: 2, nombre: 'Staff', descripcion: '', tarifa: '', imagen: null, visible: true, orden: 2 }
    const api = mockApi({
      ...base,
      'POST services.php': reply(201, created),
      'POST upload.php': reply(201, { ...created, imagen: 'services/x.webp' }),
    })
    at('/admin/servicios')
    const u = user()
    await u.click(await screen.findByRole('button', { name: 'Nuevo servicio' }))
    await u.type(field(/^Nombre del servicio/), 'Staff')
    await u.click(screen.getByRole('button', { name: 'Crear servicio' }))
    await u.upload(await screen.findByLabelText('Añadir imagen'), new File(['a'], 'a.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByRole('button', { name: 'Quitar imagen' })).toBeInTheDocument()
    expect((api.find('POST', 'upload.php')[0].body as FormData).get('target')).toBe('service')
  })

  it('crea y renombra categorías, y explica por qué no se puede eliminar una en uso', async () => {
    const api = mockApi({
      ...base,
      'POST categories.php': reply(201, { id: 3, nombre: 'Staff', slug: 'staff', orden: 3, visible: true }),
      'PUT categories.php?id=1': { ...categories[0], nombre: 'Edecanes AAA' },
      'DELETE categories.php?id=2': reply(409, { error: 'Hay perfiles que usan esta categoría.' }),
    })
    at('/admin/categorias')
    const u = user()
    await u.type(await screen.findByLabelText('Nueva categoría'), 'Staff')
    await u.click(screen.getByRole('button', { name: 'Añadir categoría' }))
    expect(await screen.findByRole('heading', { name: 'Staff' })).toBeInTheDocument()

    await u.click(screen.getByRole('button', { name: 'Renombrar Edecanes' }))
    const input = field('Nombre de la categoría')
    await u.clear(input)
    await u.type(input, 'Edecanes AAA')
    await u.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    expect(await screen.findByRole('heading', { name: 'Edecanes AAA' })).toBeInTheDocument()
    expect(api.find('PUT', 'categories.php?id=1')[0].body).toEqual({ nombre: 'Edecanes AAA' })

    await u.click(screen.getByRole('button', { name: 'Eliminar Modelos' }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Hay perfiles que usan esta categoría.')
    expect(screen.getByRole('heading', { name: 'Modelos' })).toBeInTheDocument()
  })

  it('guarda los ajustes con métricas, preguntas y el interruptor de tarifas', async () => {
    const api = mockApi({ ...base, 'PUT settings.php': { ...settings, mostrar_tarifas: true } })
    at('/admin/ajustes')
    const u = user()
    const whatsapp = await screen.findByLabelText('WhatsApp')
    await u.clear(whatsapp)
    await u.type(whatsapp, '+52 222 000')
    await u.click(field('Mostrar las tarifas en la web'))
    await u.click(screen.getByRole('tab', { name: 'Preguntas y legales' }))
    await u.click(screen.getByRole('button', { name: 'Añadir pregunta' }))
    await u.type(field('Pregunta 2'), '¿Facturan?')
    await u.type(field('Respuesta 2'), 'Sí.')
    await u.click(screen.getByRole('button', { name: 'Subir la pregunta 2' }))
    await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Ajustes guardados.')).toBeInTheDocument()

    const body = api.find('PUT', 'settings.php')[0].body as Record<string, unknown>
    expect(body).toMatchObject({
      whatsapp: '+52 222 000',
      mostrar_tarifas: true,
      metricas: [{ etiqueta: 'Eventos', valor: '120' }],
      faqs: [
        { pregunta: '¿Facturan?', respuesta: 'Sí.' },
        { pregunta: '¿Cómo cotizo?', respuesta: 'Escríbenos.' },
      ],
    })
    expect(body).not.toHaveProperty('logo')
  })

  it('subir el logo no pisa lo que se está escribiendo', async () => {
    const api = mockApi({ ...base, 'POST upload.php': reply(201, { ...settings, logo: 'logo/l.webp' }) })
    at('/admin/ajustes')
    const u = user()
    const name = await screen.findByLabelText('Nombre de la agencia')
    await u.clear(name)
    await u.type(name, 'Nombre nuevo')
    await u.upload(field('Subir logo'), new File(['a'], 'l.png', { type: 'image/png' }))
    expect(await screen.findByRole('button', { name: 'Quitar logo' })).toBeInTheDocument()
    expect(name).toHaveValue('Nombre nuevo')
    expect((api.find('POST', 'upload.php')[0].body as FormData).get('target')).toBe('logo')
  })

  it('cambia la contraseña solo si la repetición coincide', async () => {
    const api = mockApi({ ...base, 'POST auth.php?action=password': session('p2') })
    at('/admin/contrasena')
    const u = user()
    await u.type(await screen.findByLabelText('Contraseña actual'), 'actual-larga')
    await u.type(field('Contraseña nueva'), 'nueva-muy-larga')
    await u.type(field('Repite la contraseña nueva'), 'otra-distinta')
    await u.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden.')
    expect(api.find('POST', 'auth.php?action=password')).toHaveLength(0)

    await u.clear(field('Repite la contraseña nueva'))
    await u.type(field('Repite la contraseña nueva'), 'nueva-muy-larga')
    await u.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByText('Contraseña cambiada.')).toBeInTheDocument()
    expect(api.find('POST', 'auth.php?action=password')[0].body).toEqual({
      current: 'actual-larga',
      password: 'nueva-muy-larga',
    })
  })
})

describe('importador de perfiles', () => {
  it('crea los nuevos, actualiza los existentes y crea las categorías que faltan', async () => {
    const api = mockApi({
      ...base,
      'POST categories.php': { id: 9, nombre: 'Protocolo', slug: 'protocolo', orden: 3, visible: true },
      'POST talent.php': { ...adminLuis, id: 3, codigo: 'PR-01', fotos: [{ id: 1 }] },
      'PUT talent.php?id=1': { ...adminAna, fotos: [{ id: 1 }] },
    })
    at('/admin/importar')
    const csv = 'codigo;nombre;categoria;estatura;destacado\nED-01;Ana Mora;Edecanes;;sí\nPR-01;Eva Luz;Protocolo;168;no\n'
    const file = new File([csv], 'talento.csv', { type: 'text/csv' })
    await user().upload(await screen.findByLabelText('Elegir archivo'), file)

    expect(await screen.findByText('1 perfiles nuevos')).toBeInTheDocument()
    expect(screen.getByText('Categorías nuevas: Protocolo')).toBeInTheDocument()
    await user().click(screen.getByRole('button', { name: 'Importar 2 perfiles' }))

    expect(await screen.findByText(/1 perfiles nuevos, 1 actualizados/)).toBeInTheDocument()
    expect(api.find('POST', 'categories.php')[0].body).toEqual({ nombre: 'Protocolo' })
    expect(api.find('POST', 'talent.php')[0].body).toMatchObject({ codigo: 'PR-01', categoria_id: 9, estatura: 168 })
    // Al actualizar, las celdas vacías no borran datos.
    const update = api.find('PUT', 'talent.php?id=1')[0].body as Record<string, unknown>
    expect(update).toMatchObject({ nombre: 'Ana Mora', categoria_id: 1, destacado: true })
    expect(update).not.toHaveProperty('estatura')
    expect(update).not.toHaveProperty('codigo')
  })

  it('muestra los errores de la hoja con su fila', async () => {
    mockApi(base)
    at('/admin/importar')
    const file = new File(['codigo,nombre\nED 01,Ana\n'], 'malo.csv', { type: 'text/csv' })
    await user().upload(await screen.findByLabelText('Elegir archivo'), file)
    expect(await screen.findByText(/Fila 2: código "ED 01" no válido/)).toBeInTheDocument()
  })
})
