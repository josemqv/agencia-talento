import type { Photo } from './types'

/** Foto de los datos de ejemplo: debe sustituirse antes de publicar. */
export const isSample = (archivo: string | null | undefined) => !!archivo?.startsWith('https://images.unsplash.com/')

/**
 * Dirección de una imagen guardada: ruta dentro de uploads/ o, en los datos de
 * ejemplo, una dirección https://. `width` pide a Unsplash solo el tamaño necesario.
 */
export function uploadUrl(archivo: string, width?: number): string {
  if (!archivo.startsWith('https://')) return `/uploads/${archivo.split('/').map(encodeURIComponent).join('/')}`
  if (!width || !isSample(archivo)) return archivo
  const url = new URL(archivo)
  url.searchParams.set('w', String(width))
  return url.href
}

/** La principal primero; el resto conserva el orden. */
export const photosMainFirst = (fotos: Photo[]): Photo[] =>
  [...fotos].sort((a, b) => Number(b.principal) - Number(a.principal) || a.orden - b.orden)
