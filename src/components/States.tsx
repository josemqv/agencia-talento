import type { ReactNode } from 'react'

export const Loading = ({ children = 'Cargando…' }: { children?: ReactNode }) => (
  <p className="px-4 py-12 text-grafito" aria-busy="true">
    {children}
  </p>
)

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="my-6 bg-fondo p-6 text-black">
      <p className="font-semibold">{message}</p>
      <button type="button" className="btn btn-linea mt-4" onClick={onRetry}>
        Reintentar
      </button>
    </div>
  )
}
