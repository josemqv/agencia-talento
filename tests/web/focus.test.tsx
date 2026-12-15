// Foco del teclado (WCAG 2.4.3): correcciones de la revisión final.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { resetApi } from '../../src/lib/api'
import { ana, categories, services, settings } from './fixtures'
import { mockApi, reply } from './mockApi'

beforeEach(resetApi)
afterEach(() => vi.unstubAllGlobals())

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )

const session = (authenticated = true, needs_setup = false) => ({ authenticated, needs_setup, csrf: 'token' })
const adminAna = { ...ana, tarifa: '', contacto: { telefono: '', email: '' } }
const twoRows = {
  ...settings,
  metricas: [...settings.metricas, { etiqueta: 'Ciudades', valor: '9' }],
  faqs: [...settings.faqs, { id: 2, pregunta: '¿Facturan?', respuesta: 'Sí.', orden: 2 }],
}
const base = {
  'GET auth.php': session(),
  'GET talent.php?admin=1': [adminAna],
  'GET categories.php?admin=1': categories,
  'GET services.php?admin=1': services,
  'GET settings.php': twoRows,
}
const field = (label: RegExp | string) => screen.getByLabelText(label)
const button = (name: string) => screen.getByRole('button', { name })
const heading = (name: string) => screen.getByRole('heading', { name, level: 1 })
const pending = () => new Promise(() => {})

describe('anclajes de la web', () => {
  const pub = { 'GET settings.php': settings, 'GET talent.php': [ana], 'GET services.php': services }

  it('"Contacto" del menú lleva el foco al pie', async () => {
    mockApi(pub)
    at('/')
    await screen.findByRole('heading', { name: 'Preguntas frecuentes' })
    await userEvent.click(screen.getByRole('button', { name: 'Abrir el menú' }))
    const menu = within(await screen.findByRole('dialog', { name: 'Menú' }))
    await userEvent.click(menu.getByRole('link', { name: 'Contacto' }))
    await waitFor(() => expect(screen.getByRole('contentinfo')).toHaveFocus())
  })

  it('"FAQ" lleva el foco a las preguntas, también desde otra página', async () => {
    mockApi(pub)
    at('/servicios')
    const nav = within(screen.getByRole('navigation', { name: 'Principal' }))
    await userEvent.click(await nav.findByRole('link', { name: 'FAQ' }))
    const section = await screen.findByRole('region', { name: 'Preguntas frecuentes' })
    await waitFor(() => expect(section).toHaveFocus())
    // Repetir el enlace vuelve a llevar el foco.
    await userEvent.click(nav.getByRole('link', { name: 'FAQ' }))
    expect(section).toHaveFocus()
  })
})

describe('mientras se guarda, el botón conserva el foco y no repite la acción', () => {
  it.each([
    ['/admin', 'Entrar', 'POST auth.php?action=login', { 'GET auth.php': session(false) }],
    ['/admin', 'Crear administrador', 'POST auth.php?action=setup', { 'GET auth.php': session(false, true) }],
    ['/admin/contrasena', 'Cambiar contraseña', 'POST auth.php?action=password', {}],
    ['/admin/talento/1', 'Guardar cambios', 'PUT talent.php?id=1', {}],
    ['/admin/ajustes', 'Guardar cambios', 'PUT settings.php', {}],
  ])('%s: %s', async (url, name, route, extra) => {
    const [method, path] = route.split(' ') as [string, string]
    const api = mockApi({ ...base, ...extra, [route]: pending })
    at(url)
    const submit = await screen.findByRole('button', { name })
    // Sin pasar por la validación del navegador, que aquí no se prueba.
    submit.focus()
    fireEvent.submit(submit.closest('form')!)
    await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'true'))
    fireEvent.submit(submit.closest('form')!)
    expect(submit).toBeEnabled()
    expect(submit).toHaveFocus()
    expect(api.find(method, path)).toHaveLength(1)
  })

  it('en un servicio', async () => {
    const api = mockApi({ ...base, 'PUT services.php?id=1': pending })
    at('/admin/servicios')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('button', { name: 'Editar Protocolo VIP' }))
    const submit = button('Guardar cambios')
    await u.click(submit)
    await u.click(submit)
    expect(submit).toHaveAttribute('aria-disabled', 'true')
    expect(submit).toHaveFocus()
    expect(api.find('PUT', 'services.php?id=1')).toHaveLength(1)
  })

  it('en el selector de fotos, que tampoco abre ni envía nada', async () => {
    const api = mockApi({ ...base, 'POST upload.php': pending })
    at('/admin/talento/1')
    const input = await screen.findByLabelText('Añadir fotos')
    const file = () => new File(['a'], 'a.jpg', { type: 'image/jpeg' })
    input.focus()
    fireEvent.change(input, { target: { files: [file()] } })
    await waitFor(() => expect(input).toHaveAttribute('aria-disabled', 'true'))
    expect(input).toBeEnabled()
    expect(input).toHaveFocus()
    expect(fireEvent.click(input)).toBe(false)
    fireEvent.change(input, { target: { files: [file()] } })
    expect(api.find('POST', 'upload.php')).toHaveLength(1)
  })
})

describe('quitar filas en ajustes', () => {
  it.each(['cifra', 'pregunta'])('el foco pasa a la %s vecina y al final a "Añadir"', async (row) => {
    mockApi(base)
    at('/admin/ajustes')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('tab', { name: row === 'cifra' ? 'Portada y cifras' : 'Preguntas y legales' }))
    await u.click(await screen.findByRole('button', { name: `Quitar la ${row} 1` }))
    expect(button(`Quitar la ${row} 1`)).toHaveFocus()
    await u.click(button(`Quitar la ${row} 1`))
    expect(button(`Añadir ${row}`)).toHaveFocus()
  })

  it('al quitar la última fila de la lista, el foco pasa a la anterior', async () => {
    mockApi(base)
    at('/admin/ajustes')
    await userEvent.click(await screen.findByRole('tab', { name: 'Portada y cifras' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar la cifra 2' }))
    expect(button('Quitar la cifra 1')).toHaveFocus()
  })
})

describe('cambios de vista en el panel', () => {
  it('de la lista al perfil y de vuelta, el foco va al título', async () => {
    mockApi(base)
    at('/admin')
    const u = userEvent.setup()
    await u.click(await screen.findByRole('link', { name: 'Editar Ana Mora' }))
    await waitFor(() => expect(heading('Ana Mora')).toHaveFocus())
    await u.click(screen.getByRole('link', { name: 'Volver a la lista' }))
    await waitFor(() => expect(heading('Perfiles')).toHaveFocus())
  })

  it('desde el menú, el foco se queda en el menú', async () => {
    mockApi(base)
    at('/admin')
    const link = await screen.findByRole('link', { name: 'Ajustes' })
    await userEvent.click(link)
    await screen.findByLabelText('WhatsApp')
    expect(link).toHaveFocus()
  })

  const signInAgain = async (u: ReturnType<typeof userEvent.setup>) => {
    await u.type(await screen.findByLabelText('Usuario'), 'ana')
    await u.type(field('Contraseña'), 'secreto-largo')
    await u.click(button('Entrar'))
    await waitFor(() => expect(screen.queryByLabelText('Usuario')).not.toBeInTheDocument())
  }

  it('al volver a entrar, el foco regresa adonde estaba', async () => {
    mockApi({
      ...base,
      'PUT talent.php?id=1': reply(401, { error: 'Inicia sesión.' }),
      'POST auth.php?action=login': session(),
    })
    at('/admin/talento/1')
    const u = userEvent.setup()
    const save = await screen.findByRole('button', { name: 'Guardar cambios' })
    await u.click(save)
    await signInAgain(u)
    expect(save).toHaveFocus()
  })

  it('al volver a entrar, si aquello ya no existe, el foco va al título', async () => {
    const api = mockApi({
      ...base,
      'GET talent.php?admin=1': reply(401, { error: 'Inicia sesión.' }),
      'POST auth.php?action=login': session(),
    })
    at('/admin')
    const u = userEvent.setup()
    await screen.findByLabelText('Usuario')
    api.routes['GET talent.php?admin=1'] = [adminAna]
    await signInAgain(u)
    await waitFor(() => expect(heading('Perfiles')).toHaveFocus())
  })
})
