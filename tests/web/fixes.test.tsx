// Correcciones de la primera revisión de las tareas 7 y 8.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { resetApi } from '../../src/lib/api'
import { ana, categories, luis, services, settings } from './fixtures'
import { mockApi, reply } from './mockApi'

beforeEach(resetApi)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )

const session = (csrf = 'token-1', authenticated = true) => ({ authenticated, needs_setup: false, csrf })
const adminAna = { ...ana, tarifa: '', contacto: { telefono: '', email: '' } }
const adminLuis = { ...luis, tarifa: '', contacto: { telefono: '', email: '' } }
const vip = services[0]
const staff = { ...vip, id: 2, nombre: 'Staff', orden: 2 }
const base = {
  'GET auth.php': session(),
  'GET talent.php?admin=1': [adminAna, adminLuis],
  'GET categories.php?admin=1': categories,
  'GET services.php?admin=1': [vip, staff],
  'GET settings.php': {
    ...settings,
    metricas: [...settings.metricas, { etiqueta: 'Ciudades', valor: '9' }],
    faqs: [...settings.faqs, { id: 2, pregunta: '¿Facturan?', respuesta: 'Sí.', orden: 2 }],
  },
}
const [first, second] = ana.fotos
const jpg = (name: string) => new File(['a'], name, { type: 'image/jpeg' })
const field = (label: RegExp | string) => screen.getByLabelText(label)
const button = (name: string) => screen.getByRole('button', { name })

/** Respuesta que la prueba entrega cuando quiere. */
function deferred() {
  let resolve!: (value: unknown) => void
  const promise = new Promise((r) => (resolve = r))
  return { route: () => promise, resolve }
}

describe('servicios', () => {
  it('guardar el formulario no deshace un ocultado hecho con el interruptor', async () => {
    const api = mockApi({ ...base, 'PUT services.php?id=1': (c: { body: object }) => ({ ...vip, ...c.body }) })
    at('/admin/servicios')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Editar Protocolo VIP' }))
    await u.click(screen.getByRole('switch', { name: 'Visible en la web: Protocolo VIP' }))
    await waitFor(() => expect(field('Visible en la web')).not.toBeChecked())
    await u.click(button('Guardar cambios'))
    await waitFor(() => expect(api.find('PUT', 'services.php?id=1')).toHaveLength(2))
    expect(api.find('PUT', 'services.php?id=1')[1].body).toMatchObject({ visible: false })
  })

  it('avisa antes de descartar lo escrito al abrir otro formulario', async () => {
    mockApi(base)
    at('/admin/servicios')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Editar Protocolo VIP' }))
    await u.type(field('Descripción'), ' Más.')

    for (const other of ['Editar Staff', 'Nuevo servicio']) {
      await u.click(button(other))
      await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
      expect(field('Descripción')).toHaveValue('Atención a invitados. Más.')
    }

    await u.click(button('Editar Staff'))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, descartar' }))
    expect(field('Nombre del servicio')).toHaveValue('Staff')
  })

  it('sin cambios no pregunta, y al cerrar el foco vuelve a "Editar"', async () => {
    mockApi(base)
    at('/admin/servicios')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Editar Protocolo VIP' }))
    await u.click(button('Cerrar'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Editar Protocolo VIP')).toHaveFocus()
    await u.click(button('Nuevo servicio'))
    await u.click(button('Cerrar'))
    expect(button('Nuevo servicio')).toHaveFocus()
  })
})

/** Los navegadores quitan el foco a un nodo que se cambia de sitio; jsdom no, así que se imita. */
function blurOnMove() {
  for (const method of ['insertBefore', 'appendChild'] as const) {
    const original = Node.prototype[method] as (...args: Node[]) => Node
    vi.spyOn(Node.prototype, method).mockImplementation(function (this: Node, ...args: Node[]) {
      if (args[0].contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
      return original.apply(this, args) as never
    })
  }
}

describe('foco', () => {
  beforeEach(blurOnMove)

  it('se conserva al mover una foto', async () => {
    mockApi({ ...base, 'PUT upload.php?action=order': [{ ...second, orden: 1 }, { ...first, orden: 2 }] })
    at('/admin/talento/1')
    const after = await screen.findByRole('button', { name: 'Mover la foto 1 después' })
    await userEvent.click(after)
    await waitFor(() => expect(after).toHaveAccessibleName('Mover la foto 2 después'))
    expect(after).toHaveFocus()
  })

  it.each(['Bajar la cifra 1', 'Bajar la pregunta 1'])('se conserva con «%s» en ajustes', async (name) => {
    mockApi(base)
    at('/admin/ajustes')
    await userEvent.click(await screen.findByRole('tab', { name: name.includes('cifra') ? 'Portada y cifras' : 'Preguntas y legales' }))
    const down = await screen.findByRole('button', { name })
    await userEvent.click(down)
    expect(down).toHaveAccessibleName(name.replace('1', '2'))
    expect(down).toHaveFocus()
  })

  it('se queda en el botón al hacer principal una foto', async () => {
    mockApi({
      ...base,
      'PUT upload.php?action=primary&id=11': [{ ...first, principal: false }, { ...second, principal: true }],
    })
    at('/admin/talento/1')
    const make = await screen.findByRole('button', { name: 'Hacer principal la foto 2' })
    await userEvent.click(make)
    await waitFor(() => expect(make).toHaveAccessibleName('Principal: foto 2'))
    expect(make).toHaveFocus()
  })

  it.each([
    ['/admin', 'Eliminar Ana Mora', 'DELETE talent.php?id=1', { ok: true }, 'Perfiles'],
    ['/admin/talento/1', 'Eliminar la foto 2', 'DELETE upload.php?id=11', [first], 'Fotos'],
  ])('después de eliminar en %s va al encabezado', async (url, name, route, result, heading) => {
    mockApi({ ...base, [route]: result })
    at(url)
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: heading })).toHaveFocus())
  })

  it('vuelve a "Renombrar" al cerrar el cambio de nombre de una categoría', async () => {
    mockApi({ ...base, 'PUT categories.php?id=1': { ...categories[0], nombre: 'Azafatas' } })
    at('/admin/categorias')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Renombrar Edecanes' }))
    await u.click(button('Cancelar'))
    expect(button('Renombrar Edecanes')).toHaveFocus()
    await u.click(button('Renombrar Edecanes'))
    await u.type(field('Nombre de la categoría'), 'x')
    await u.click(button('Guardar nombre'))
    await waitFor(() => expect(button('Renombrar Azafatas')).toHaveFocus())
  })
})

describe('fotos', () => {
  it('desactiva sus botones mientras sube', async () => {
    const upload = deferred()
    mockApi({ ...base, 'POST upload.php': upload.route })
    at('/admin/talento/1')
    const u = userEvent.setup()
    await u.upload(await screen.findByLabelText('Añadir fotos'), jpg('a.jpg'))
    const names = ['Eliminar la foto 1', 'Hacer principal la foto 2', 'Mover la foto 1 después']
    for (const name of names) expect(button(name)).toHaveAttribute('aria-disabled', 'true')
    await u.click(button('Eliminar la foto 1'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    upload.resolve(ana.fotos)
    await waitFor(() => expect(button('Eliminar la foto 1')).toHaveAttribute('aria-disabled', 'false'))
  })

  it('si fallan todas no dice que se subieron 0, y muestra cada error', async () => {
    const errors = vi.spyOn(console, 'error')
    mockApi({ ...base, 'POST upload.php': reply(415, { error: 'Tipo no admitido.' }) })
    at('/admin/talento/1')
    await userEvent.upload(await screen.findByLabelText('Añadir fotos'), [jpg('a.jpg'), jpg('a.jpg')])
    await waitFor(() => expect(screen.getAllByText('a.jpg: Tipo no admitido.')).toHaveLength(2))
    expect(screen.queryByText(/se subieron 0/i)).not.toBeInTheDocument()
    expect(errors).not.toHaveBeenCalled()
  })
})

describe('cambios sin guardar', () => {
  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true })
    fireEvent(window, event)
    return event.defaultPrevented
  }

  it('en un perfil, avisa al salir por un enlace o cerrando la página', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    mockApi({ ...base, 'PUT talent.php?id=1': adminAna })
    at('/admin/talento/1')
    const u = userEvent.setup()
    const name = await screen.findByLabelText(/^Nombre/)
    expect(leave()).toBe(false)
    await u.type(name, ' Luz')
    expect(leave()).toBe(true)
    await u.click(screen.getByRole('link', { name: 'Volver a la lista' }))
    await u.click(button('Cerrar sesión'))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(name).toHaveValue('Ana Mora Luz')

    await u.click(button('Guardar cambios'))
    await screen.findByText('Cambios guardados.')
    expect(leave()).toBe(false)
  })

  it('en ajustes, avisa y deja salir si se acepta', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockApi(base)
    at('/admin/ajustes')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Dirección'), ' Centro')
    await u.click(screen.getByRole('link', { name: 'Perfiles' }))
    expect(confirm).toHaveBeenCalledOnce()
    expect(await screen.findByRole('heading', { name: 'Perfiles' })).toBeInTheDocument()
    expect(leave()).toBe(false)
  })
})

describe('listas', () => {
  it('un orden que falla no deshace lo que cambió mientras tanto', async () => {
    const order = deferred()
    mockApi({ ...base, 'PUT talent.php?action=reorder': order.route, 'PUT talent.php?id=1': { ...adminAna, visible: false } })
    at('/admin')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Bajar Ana Mora' }))
    const toggle = screen.getByRole('switch', { name: 'Visible en la web: Ana Mora' })
    await u.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
    order.resolve(reply(500, { error: 'Error interno del servidor.' }))
    await screen.findByRole('alert')
    expect(button('Subir Ana Mora')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('switch', { name: 'Visible en la web: Ana Mora' })).toHaveAttribute('aria-checked', 'false')
  })

  it('al volver a entrar se recargan las que fallaron por la sesión', async () => {
    const api = mockApi({
      ...base,
      'GET talent.php?admin=1': reply(401, { error: 'Inicia sesión.' }),
      'POST auth.php?action=login': session('t2'),
    })
    at('/admin')
    const u = userEvent.setup()
    await u.type(await screen.findByLabelText('Usuario'), 'ana')
    await u.type(field('Contraseña'), 'secreto-largo')
    api.routes['GET talent.php?admin=1'] = [adminAna]
    await u.click(button('Entrar'))
    expect(await screen.findByRole('heading', { name: 'Ana Mora' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('la región de aviso existe antes de tener texto', async () => {
    mockApi(base)
    at('/admin/contrasena')
    await screen.findByLabelText('Contraseña actual')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('web pública', () => {
  const pub = {
    'GET settings.php': settings,
    'GET categories.php': categories,
    'GET talent.php': [ana, luis],
    'GET talent.php?slug=ana-mora': ana,
  }

  it('si fallan los ajustes, ofrece reintentar donde iban los botones', async () => {
    const api = mockApi({ ...pub, 'GET settings.php': reply(500, { error: 'Error interno del servidor.' }) })
    at('/modelo/ana-mora')
    const main = within(await screen.findByRole('main'))
    const retry = await main.findByRole('button', { name: 'Reintentar' })
    expect(main.getByText(/no pudimos cargar los botones para cotizar/i)).toBeInTheDocument()
    api.routes['GET settings.php'] = settings
    await userEvent.click(retry)
    expect(await main.findByRole('link', { name: 'Cotizar por WhatsApp' })).toBeInTheDocument()
  })

  it('si fallan las categorías, lo dice y permite reintentar', async () => {
    const api = mockApi({ ...pub, 'GET categories.php': reply(500, { error: 'Error interno del servidor.' }) })
    at('/catalogo?categoria=modelos')
    expect(await screen.findByRole('alert')).toHaveTextContent(/no pudimos cargar las categorías/i)
    api.routes['GET categories.php'] = categories
    await userEvent.click(button('Reintentar'))
    expect(await screen.findByRole('button', { name: 'Modelos' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('link', { name: /Ana Mora/ })).not.toBeInTheDocument()
  })

  it('con ?categoria= no enseña todos los perfiles mientras carga las categorías', async () => {
    const wait = deferred()
    const api = mockApi({ ...pub, 'GET categories.php': wait.route })
    at('/catalogo?categoria=modelos')
    await waitFor(() => expect(api.find('GET', 'talent.php')).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('link', { name: /Ana Mora/ })).not.toBeInTheDocument()
    wait.resolve(categories)
    expect(await screen.findByRole('link', { name: /Luis Paz/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Ana Mora/ })).not.toBeInTheDocument()
  })
})

describe('quitar imágenes', () => {
  const confirmRemoval = async (u: ReturnType<typeof userEvent.setup>, name: string) => {
    await u.click(await screen.findByRole('button', { name }))
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, eliminar' }))
  }

  it('al quitar el logo el foco pasa a "Subir logo"', async () => {
    mockApi({ ...base, 'GET settings.php': { ...settings, logo: 'logo/l.webp' }, 'PUT settings.php': settings })
    at('/admin/ajustes')
    await confirmRemoval(userEvent.setup(), 'Quitar logo')
    await waitFor(() => expect(field('Subir logo')).toHaveFocus())
  })

  it('al quitar la imagen de un servicio el foco pasa a "Añadir imagen"', async () => {
    const withImage = { ...vip, imagen: 'services/a.webp' }
    mockApi({ ...base, 'GET services.php?admin=1': [withImage], 'PUT services.php?id=1': vip })
    at('/admin/servicios')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Editar Protocolo VIP' }))
    await confirmRemoval(u, 'Quitar imagen')
    await waitFor(() => expect(field('Añadir imagen')).toHaveFocus())
  })
})
