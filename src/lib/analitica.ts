// Google Analytics 4, Google Tag Manager y Meta Pixel, según los identificadores del
// panel. Solo en la web pública: el panel nunca los carga.
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import type { Settings } from './types'

interface Fbq {
  (...args: unknown[]): void
  callMethod?: (...args: unknown[]) => void
  queue: unknown[]
  loaded: boolean
  version: string
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    fbq?: Fbq
  }
}

function load(id: string, src: string): boolean {
  if (document.getElementById(id)) return false
  document.head.append(Object.assign(document.createElement('script'), { id, src, async: true }))
  return true
}

function google(id: string) {
  const layer = (window.dataLayer ??= [])
  if (id.startsWith('GTM-')) {
    if (load('gtm', `https://www.googletagmanager.com/gtm.js?id=${id}`)) layer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    return
  }
  if (!load('ga4', `https://www.googletagmanager.com/gtag/js?id=${id}`)) return
  // gtag.js exige el objeto `arguments`, no una lista. GA4 ya cuenta los cambios de página.
  const gtag: (...args: unknown[]) => void = function () {
    layer.push(arguments)
  }
  gtag('js', new Date())
  gtag('config', id)
}

function pixel(id: string) {
  if (window.fbq) return
  const fbq: Fbq = Object.assign(
    (...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args)
      else fbq.queue.push(args)
    },
    { queue: [], loaded: true, version: '2.0' },
  )
  window.fbq = fbq
  load('meta-pixel', 'https://connect.facebook.net/en_US/fbevents.js')
  fbq('init', id)
}

export function useAnalitica(settings: Settings | null) {
  const { pathname } = useLocation()
  const ga4 = settings?.ga4_id
  const meta = settings?.pixel_id
  useEffect(() => {
    if (ga4) google(ga4)
  }, [ga4])
  useEffect(() => {
    if (!meta) return
    pixel(meta)
    window.fbq?.('track', 'PageView')
  }, [meta, pathname])
}
