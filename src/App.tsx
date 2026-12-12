import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import SiteLayout from './components/SiteLayout'
import { Loading } from './components/States'
import Catalogo from './pages/Catalogo'
import Inicio from './pages/Inicio'
import NotFound from './pages/NotFound'
import Perfil from './pages/Perfil'
import Seleccion from './pages/Seleccion'
import Servicios from './pages/Servicios'

// El panel se descarga aparte: los visitantes no lo necesitan.
const AdminApp = lazy(() => import('./admin/AdminApp'))

export default function App() {
  return (
    <Routes>
      <Route
        path="admin/*"
        element={
          <Suspense fallback={<Loading />}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route element={<SiteLayout />}>
        <Route index element={<Inicio />} />
        <Route path="catalogo" element={<Catalogo />} />
        <Route path="modelo/:slug" element={<Perfil />} />
        <Route path="servicios" element={<Servicios />} />
        <Route path="seleccion" element={<Seleccion />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
