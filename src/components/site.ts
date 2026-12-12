import { createContext, useContext, useEffect } from 'react'
import type { ApiFailure } from '../lib/api'
import type { Settings } from '../lib/types'

export interface Site {
  settings: Settings | null
  error: ApiFailure | null
  reload: () => void
}

export const SiteContext = createContext<Site>({ settings: null, error: null, reload: () => {} })

export const useSite = () => useContext(SiteContext)

export const DEFAULT_NAME = 'Agencia de talento'

/** Título de la pestaña: "Página | Agencia". */
export function useTitle(page?: string) {
  const { settings } = useSite()
  const agency = settings?.nombre_agencia || DEFAULT_NAME
  useEffect(() => {
    document.title = page ? `${page} | ${agency}` : agency
  }, [page, agency])
}
