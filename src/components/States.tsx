import type { ReactNode } from 'react'

export const Loading = ({ children = 'Cargando…' }: { children?: ReactNode }) => (
  <p className="marco py-12 text-piedra" aria-busy="true">
    {children}
  </p>
)

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="my-6 border border-linea bg-white p-6 text-tinta">
      <p className="font-semibold">{message}</p>
      <button type="button" className="btn btn-linea mt-4" onClick={onRetry}>
        Reintentar
      </button>
    </div>
  )
}
