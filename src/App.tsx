import { Route, Routes } from 'react-router'
import SiteLayout from './components/SiteLayout'
import Catalogo from './pages/Catalogo'
import Inicio from './pages/Inicio'
import NotFound from './pages/NotFound'
import Perfil from './pages/Perfil'
import Servicios from './pages/Servicios'

export default function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<Inicio />} />
        <Route path="catalogo" element={<Catalogo />} />
        <Route path="modelo/:slug" element={<Perfil />} />
        <Route path="servicios" element={<Servicios />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
