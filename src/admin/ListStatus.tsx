import type { ReactNode } from 'react'
import { ErrorState, Loading } from '../components/States'
import type { ApiFailure } from '../lib/api'
import { ErrorMessage } from './ui'

interface Props {
  list: { loading: boolean; loadError: ApiFailure | null; reload: () => void; error: string; announcement: string }
  children: ReactNode
}

/** Estados comunes de las listas del panel: carga, error y avisos. */
export default function ListStatus({ list, children }: Props) {
  if (list.loadError) return <ErrorState message={list.loadError.message} onRetry={list.reload} />
  if (list.loading) return <Loading />
  return (
    <div className="grid gap-3">
      <ErrorMessage>{list.error}</ErrorMessage>
      <p role="status" className="sr-only">
        {list.announcement}
      </p>
      {children}
    </div>
  )
}
