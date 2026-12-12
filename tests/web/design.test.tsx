import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../src/App'
import { filtrar } from '../../src/lib/filtros'
import { ana, categories, luis, services, settings } from './fixtures'
import { mockApi } from './mockApi'

const base = {
  'GET settings.php': settings,
  'GET categories.php': categories,
  'GET services.php': services,
  'GET talent.php': [ana, luis],
  'GET talent.php?slug=ana-mora': ana,
  'GET events.php': [{ id: 1, nombre: 'Feria', imagen: 'events/a.webp', visible: true, orden: 1 }],
}

const open = (path: string) => {
  mockApi(base)
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

beforeEach(() => localStorage.clear())

describe('filtros', () => {
  const none = { buscar: '', provincia: '', idioma: '', estatura: 0 }

  it('busca sin tildes y filtra por provincia, idioma y estatura', () => {
    const names = (f: Partial<typeof none>) => filtrar([ana, luis], { ...none, ...f }).map((t) => t.nombre)
    expect(names({ buscar: 'ANÁ' })).toEqual(['Ana Mora'])
    expect(names({ provincia: 'Heredia' })).toEqual(['Luis Paz'])
    expect(names({ idioma: 'ingles' })).toEqual(['Ana Mora'])
    expect(names({ estatura: 170 })).toEqual(['Ana Mora'])
  })

  it('el catálogo aplica los filtros de la dirección', async () => {
    open('/catalogo?idioma=Ingl%C3%A9s')
    expect(await screen.findByRole('link', { name: /Ana Mora/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Luis Paz/ })).toBeNull()
  })
})

describe('favoritos', () => {
  it('se marcan y se envían juntos por WhatsApp', async () => {
    const user = userEvent.setup()
    open('/catalogo')
    await user.click(await screen.findByRole('button', { name: 'Favorito: Ana Mora' }))
    await user.click(screen.getByRole('button', { name: 'Favorito: Luis Paz' }))
    await user.click(screen.getByRole('link', { name: 'Favoritos (2)' }))

    expect(await screen.findByText('2 perfiles elegidos')).toBeTruthy()
    const link = within(screen.getByRole('main')).getByRole('link', { name: 'Cotizar por WhatsApp' }) as HTMLAnchorElement
    const text = decodeURIComponent(link.href)
    expect(text).toContain('/modelo/ana-mora')
    expect(text).toContain('/modelo/luis-paz')
  })

  it('el perfil tiene barra de WhatsApp y flechas de foto', async () => {
    const user = userEvent.setup()
    open('/modelo/ana-mora')
    await user.click(await screen.findByRole('button', { name: 'Foto siguiente' }))
    expect(screen.getByRole('img', { name: 'Ana Mora, foto 2 de 2' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Escribir por WhatsApp' })).toBeTruthy()
  })
})

describe('portada', () => {
  it('muestra la galería de eventos', async () => {
    open('/')
    const section = await screen.findByRole('region', { name: 'Eventos realizados' })
    expect(within(section).getByText('Feria')).toBeTruthy()
  })
})
