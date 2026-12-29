// Fallos encontrados en la revisión completa de diciembre de 2026.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { resetApi } from '../../src/lib/api'
import { mensajeCasting, SOLICITUD_VACIA } from '../../src/lib/cotizacion'
import { colocarMientrasCarga } from '../../src/lib/desplazamiento'
import { ana } from './fixtures'
import { mockApi } from './mockApi'

beforeEach(resetApi)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('mensaje del casting', () => {
  it('ordena las fechas escritas al revés', () => {
    const message = mensajeCasting([], { ...SOLICITUD_VACIA, desde: '2027-03-10', hasta: '2027-03-08' })
    expect(message).toContain('Fecha: del 8 de marzo de 2027 al 10 de marzo de 2027')
  })

  it('con una sola fecha o la misma dos veces no inventa un intervalo', () => {
    const fecha = (desde: string, hasta: string) =>
      /Fecha: (.*)/.exec(mensajeCasting([], { ...SOLICITUD_VACIA, desde, hasta }))?.[1]
    expect(fecha('2027-03-10', '')).toBe('10 de marzo de 2027')
    expect(fecha('2027-03-10', '2027-03-10')).toBe('10 de marzo de 2027')
    expect(fecha('', '2027-03-10')).toBe('hasta el 10 de marzo de 2027')
  })
})

describe('importador', () => {
  it('reconoce una categoría existente escrita sin tildes', async () => {
    const saved = { ...ana, id: 9, fotos: [] }
    const api = mockApi({
      'GET auth.php': { authenticated: true, needs_setup: false, csrf: 't' },
      'GET talent.php?admin=1': [],
      'GET categories.php?admin=1': [{ id: 7, nombre: 'Protocolo bilingüe', slug: 'protocolo-bilingue', orden: 1, visible: true }],
      'POST talent.php': saved,
      'POST categories.php': (call: { body: unknown }) => ({ id: 8, orden: 2, visible: true, slug: 'x', ...(call.body as object) }),
    })
    render(
      <MemoryRouter initialEntries={['/admin/importar']}>
        <App />
      </MemoryRouter>,
    )
    const csv = 'codigo,nombre,categoria\nA-1,Ana,PROTOCOLO BILINGUE\nA-2,Eva,Animación\nA-3,Iris,animacion\n'
    await userEvent.upload(await screen.findByLabelText('Elegir archivo'), new File([csv], 'hoja.csv', { type: 'text/csv' }))
    expect(await screen.findByText('Categorías nuevas: Animación')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Importar 3 perfiles' }))
    await waitFor(() => expect(api.find('POST', 'talent.php')).toHaveLength(3))
    expect(api.find('POST', 'categories.php').map((c) => c.body)).toEqual([{ nombre: 'Animación' }])
    expect(api.find('POST', 'talent.php').map((c) => (c.body as { categoria_id: number }).categoria_id)).toEqual([7, 8, 8])
  })
})

describe('colocarMientrasCarga', () => {
  it('recoloca al cambiar el alto y se detiene cuando la persona toma el control', () => {
    let resize = () => {}
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {}
        disconnect = disconnect
      },
    )
    const colocar = vi.fn(() => false)
    colocarMientrasCarga(colocar)
    resize()
    expect(colocar).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('wheel'))
    expect(disconnect).toHaveBeenCalledOnce()
  })
})
