import { createContext, useContext, useEffect } from 'react'
import type { ApiFailure } from '../lib/api'
import { applySeo, PAGES, type Seo } from '../lib/seo'
import type { Settings } from '../lib/types'

export interface Site {
  settings: Settings | null
  error: ApiFailure | null
  reload: () => void
  openCasting: () => void
}

export const SiteContext = createContext<Site>({ settings: null, error: null, reload: () => {}, openCasting: () => {} })

export const useSite = () => useContext(SiteContext)

export const DEFAULT_NAME = 'Agencia de talento'

export const useAgency = () => useSite().settings?.nombre_agencia || DEFAULT_NAME

/** Etiquetas de la página; `title` sin la agencia, que se añade al final. */
export function useSeo({ title, ...seo }: Partial<Omit<Seo, 'siteName'>>) {
  const { settings } = useSite()
  const agency = useAgency()
  const data: Seo = {
    ...seo,
    title: title ? `${title} | ${agency}` : settings?.seo_titulo || agency,
    image: seo.image ?? settings?.hero_imagen,
    siteName: agency,
  }
  // Hasta tener el nombre de la agencia valen las etiquetas que envió el servidor.
  const json = settings ? JSON.stringify(data) : ''
  useEffect(() => {
    if (json) applySeo(JSON.parse(json))
  }, [json])
}

export function usePageSeo(path: keyof typeof PAGES) {
  const [title, description] = PAGES[path]
  useSeo({ title, description, path })
}
