import type { Photo } from './types'

export const uploadUrl = (archivo: string): string =>
  `/uploads/${archivo.split('/').map(encodeURIComponent).join('/')}`

/** La principal primero; el resto conserva el orden. */
export const photosMainFirst = (fotos: Photo[]): Photo[] =>
  [...fotos].sort((a, b) => Number(b.principal) - Number(a.principal) || a.orden - b.orden)
