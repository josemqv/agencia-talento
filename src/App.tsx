import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import SiteLayout from './components/SiteLayout'
import { Loading } from './components/States'
import Agencia from './pages/Agencia'
import Catalogo from './pages/Catalogo'
import Inicio from './pages/Inicio'
import Legal from './pages/Legal'
import NotFound from './pages/NotFound'
import Perfil from './pages/Perfil'
import Postulate from './pages/Postulate'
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
        <Route path="agencia" element={<Agencia />} />
        <Route path="postulate" element={<Postulate />} />
        <Route path="privacidad" element={<Legal campo="privacidad" />} />
        <Route path="terminos" element={<Legal campo="terminos" />} />
        {/* Enlace corto al casting: abre el cajón sobre el catálogo. */}
        <Route path="seleccion" element={<Navigate to="/catalogo?casting=" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
