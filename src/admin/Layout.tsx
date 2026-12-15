import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { apiSend } from '../lib/api'
import { ErrorMessage } from './ui'
import { confirmLeave } from './unsaved'

const NAV = [
  { to: '/admin', label: 'Perfiles' },
  { to: '/admin/servicios', label: 'Servicios' },
  { to: '/admin/eventos', label: 'Eventos' },
  { to: '/admin/categorias', label: 'Categorías' },
  { to: '/admin/configuracion', label: 'Ajustes' },
  { to: '/admin/contrasena', label: 'Contraseña' },
]

export default function Layout({ onLogout }: { onLogout: () => void }) {
  const [error, setError] = useState('')

  async function logout() {
    if (!confirmLeave()) return
    setError('')
    try {
      await apiSend('POST', 'auth.php?action=logout')
      onLogout()
    } catch (failure) {
      setError((failure as Error).message)
    }
  }

  return (
    <div className="min-h-screen bg-papel">
      <header className="sobre-oscuro bg-tinta text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
          <p className="nombre text-lg">Panel de la agencia</p>
          <div className="flex gap-4">
            <a href="/" target="_blank" rel="noopener" className="enlace inline-flex min-h-11 items-center">
              Ver la web
            </a>
            <button type="button" className="enlace min-h-11" onClick={logout}>
              Cerrar sesión
            </button>
          </div>
        </div>
        <nav aria-label="Panel" className="mx-auto max-w-5xl px-2 pb-2">
          <ul className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/admin'}
                  className="flex min-h-11 items-center rounded-full px-3 font-semibold hover:bg-white/15 aria-[current=page]:bg-white aria-[current=page]:text-tinta"
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <ErrorMessage>{error}</ErrorMessage>
        <Outlet />
      </main>
    </div>
  )
}
