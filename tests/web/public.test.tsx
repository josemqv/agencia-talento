import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { ana, categories, luis, services, settings } from './fixtures'
import { mockApi, reply } from './mockApi'

afterEach(() => vi.unstubAllGlobals())

const at = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  )

const base = {
  'GET settings.php': settings,
  'GET categories.php': categories,
  'GET talent.php': [ana, luis],
  'GET talent.php?slug=ana-mora': ana,
  'GET services.php': services,
}

describe('perfil', () => {
  it('muestra los botones de WhatsApp y correo con el mensaje prellenado', async () => {
    mockApi(base)
    at('/modelo/ana-mora')
    const main = within(await screen.findByRole('main'))
    const wa = await main.findByRole('link', { name: /cotizar por whatsapp/i })
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/)
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('Ana Mora')
    const mail = main.getByRole('link', { name: /cotizar por correo/i })
    expect(mail.getAttribute('href')).toMatch(/^mailto:hola@prueba\.mx\?subject=/)
    expect(main.getByText('172 cm')).toBeInTheDocument()
  })

  it('oculta WhatsApp si no hay número y correo si no hay dirección', async () => {
    mockApi({ ...base, 'GET settings.php': { ...settings, whatsapp: '' } })
    const first = at('/modelo/ana-mora')
    await screen.findAllByRole('link', { name: /cotizar por correo/i })
    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument()
    first.unmount()

    mockApi({ ...base, 'GET settings.php': { ...settings, correo: '' } })
    at('/modelo/ana-mora')
    await screen.findAllByRole('link', { name: /cotizar por whatsapp/i })
    expect(screen.queryByRole('link', { name: /correo/i })).not.toBeInTheDocument()
  })

  it('nunca muestra el contacto privado aunque la API lo enviara', async () => {
    mockApi({
      ...base,
      'GET talent.php?slug=ana-mora': { ...ana, contacto: { telefono: '999 888 7777', email: 'ana@privado.mx' } },
    })
    at('/modelo/ana-mora')
    await screen.findByRole('heading', { level: 1, name: 'Ana Mora' })
    expect(document.body.innerHTML).not.toContain('999 888 7777')
    expect(document.body.innerHTML).not.toContain('ana@privado.mx')
  })

  it('muestra la tarifa solo si el ajuste lo permite', async () => {
    mockApi({ ...base, 'GET talent.php?slug=ana-mora': { ...ana, tarifa: '$1,500 por día' } })
    const first = at('/modelo/ana-mora')
    await screen.findByRole('heading', { level: 1, name: 'Ana Mora' })
    expect(screen.queryByText('$1,500 por día')).not.toBeInTheDocument()
    first.unmount()

    mockApi({
      ...base,
      'GET settings.php': { ...settings, mostrar_tarifas: true },
      'GET talent.php?slug=ana-mora': { ...ana, tarifa: '$1,500 por día' },
    })
    at('/modelo/ana-mora')
    expect(await screen.findByText('$1,500 por día')).toBeInTheDocument()
  })

  it('cambia la foto grande al elegir una miniatura', async () => {
    mockApi(base)
    at('/modelo/ana-mora')
    const big = await screen.findByRole('img', { name: 'Ana Mora, foto 1 de 2' })
    expect(big).toHaveAttribute('src', '/uploads/talent/ED-01/a.webp')
    await userEvent.click(screen.getByRole('button', { name: 'Ver foto 2 de 2' }))
    expect(screen.getByRole('img', { name: 'Ana Mora, foto 2 de 2' })).toHaveAttribute(
      'src',
      '/uploads/talent/ED-01/b.webp',
    )
  })

  it('un perfil inexistente u oculto muestra que no está disponible', async () => {
    mockApi({ ...base, 'GET talent.php?slug=nadie': reply(404, { error: 'No encontrado.' }) })
    at('/modelo/nadie')
    expect(await screen.findByRole('heading', { name: /no está disponible/i })).toBeInTheDocument()
  })
})

describe('catálogo', () => {
  it('filtra por categoría', async () => {
    const api = mockApi(base)
    at('/catalogo')
    await screen.findByRole('link', { name: /Ana Mora/ })
    expect(screen.getByRole('link', { name: /Luis Paz/ })).toBeInTheDocument()

    const filter = screen.getByRole('button', { name: 'Modelos' })
    await userEvent.click(filter)
    expect(filter).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('link', { name: /Ana Mora/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Luis Paz/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 perfil')
    expect(api.find('GET', 'talent.php')).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Todos' }))
    expect(screen.getByRole('link', { name: /Ana Mora/ })).toBeInTheDocument()
  })

  it('tolera un talento cuya categoría está oculta', async () => {
    mockApi({ ...base, 'GET talent.php': [{ ...ana, categoria_id: 99 }] })
    at('/catalogo')
    expect(await screen.findByRole('link', { name: /Ana Mora/ })).toHaveAttribute('href', '/modelo/ana-mora')
  })

  it('muestra carga y después el estado vacío', async () => {
    mockApi({ ...base, 'GET talent.php': [] })
    at('/catalogo')
    expect(screen.getByText('Cargando perfiles…')).toBeInTheDocument()
    expect(await screen.findByText(/todavía no hay perfiles/i)).toBeInTheDocument()
  })

  it('muestra el error y permite reintentar', async () => {
    const api = mockApi({ ...base, 'GET talent.php': reply(500, { error: 'Error interno del servidor.' }) })
    at('/catalogo')
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor.')
    api.routes['GET talent.php'] = [ana]
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('link', { name: /Ana Mora/ })).toBeInTheDocument()
  })
})

describe('resto del sitio', () => {
  it('cada servicio ofrece WhatsApp y correo', async () => {
    mockApi(base)
    at('/servicios')
    const item = (await screen.findByRole('heading', { name: 'Protocolo VIP' })).closest('article')!
    const wa = within(item).getByRole('link', { name: /whatsapp/i })
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('Protocolo VIP')
    expect(within(item).getByRole('link', { name: /correo/i })).toBeInTheDocument()
  })

  it('el inicio usa los textos de ajustes y solo enlaza las redes configuradas', async () => {
    mockApi(base)
    at('/')
    expect(await screen.findByRole('heading', { level: 1, name: settings.hero_titulo })).toBeInTheDocument()
    expect(screen.getByText('¿Cómo cotizo?')).toBeInTheDocument()
    expect(screen.getByText('120')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', settings.instagram)
    expect(screen.queryByRole('link', { name: 'Facebook' })).not.toBeInTheDocument()
    await waitFor(() => expect(document.title).toContain('Agencia Prueba'))
  })

  it('una ruta desconocida muestra la página de no encontrado', async () => {
    mockApi(base)
    at('/no-existe')
    expect(await screen.findByRole('heading', { name: /no encontramos esa página/i })).toBeInTheDocument()
  })
})
