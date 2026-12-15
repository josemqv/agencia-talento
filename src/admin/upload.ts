import { apiSend } from '../lib/api'

export const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_BYTES = 8 * 1024 * 1024

/** Motivo por el que el servidor rechazaría el archivo, o '' si parece válido. */
export function imageProblem(file: File): string {
  if (file.type && !ACCEPT.split(',').includes(file.type)) return 'solo se admiten fotos JPG, PNG o WebP.'
  if (file.size > MAX_BYTES) return 'pesa más de 8 MB.'
  return ''
}

/** Sube una imagen por petición: así un lote grande no supera el límite del servidor. */
export function uploadImage<T>(target: 'talent' | 'service' | 'event' | 'logo' | 'hero', file: File, id?: number): Promise<T> {
  const problem = imageProblem(file)
  if (problem) return Promise.reject(new Error(problem))
  const form = new FormData()
  form.set('target', target)
  if (id !== undefined) form.set('id', String(id))
  form.append('files[]', file)
  return apiSend<T>('POST', 'upload.php', form)
}
