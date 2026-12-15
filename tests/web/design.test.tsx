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
  const none = { buscar: '', provincia: '', idioma: '', estatura: 0, genero: '', especialidad: '' }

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

describe('casting', () => {
  it('se añaden perfiles y se envían juntos por WhatsApp con enlace compartible', async () => {
    const user = userEvent.setup()
    open('/catalogo')
    await user.click(await screen.findByRole('button', { name: 'Añadir al casting: Ana Mora' }))
    await user.click(screen.getByRole('button', { name: 'Añadir al casting: Luis Paz' }))
    await user.click(screen.getByRole('button', { name: 'Casting (2)' }))

    const drawer = await screen.findByRole('dialog', { name: 'Tu casting' })
    const link = within(drawer).getByRole('link', { name: 'Enviar por WhatsApp' }) as HTMLAnchorElement
    const text = decodeURIComponent(link.href)
    expect(text).toContain('Ana Mora (ED-01)')
    expect(text).toContain('Luis Paz (MO-01)')
    expect(text).toContain('casting=ED-01,MO-01')
  })

  it('el perfil abre las fotos a pantalla completa y tiene WhatsApp flotante', async () => {
    const user = userEvent.setup()
    open('/modelo/ana-mora')
    await user.click(await screen.findByRole('button', { name: 'Ampliar foto 1 de 2' }))
    await user.click(await screen.findByRole('button', { name: 'Foto siguiente' }))
    expect(screen.getAllByRole('img', { name: 'Ana Mora, foto 2 de 2' }).length).toBeGreaterThan(0)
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
