import { Route, Routes } from 'react-router'

export default function App() {
  return (
    <Routes>
      <Route
        path="*"
        element={
          <main className="p-4">
            <h1 className="text-2xl font-semibold">Agencia de talento</h1>
            <p>Sitio en construcción.</p>
          </main>
        }
      />
    </Routes>
  )
}
