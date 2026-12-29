import { shareUrl } from './casting'
import type { Talent } from './types'

export const EVENTOS = [
  'Congreso o feria', 'Lanzamiento de marca', 'Gala o premiación', 'Pasarela', 'Activación BTL', 'Sesión de fotos o video', 'Otro',
]
export const JORNADAS = ['4 horas', '8 horas', 'Completa']
export const EXTRAS = ['Vestuario o uniforme', 'Maquillaje y peinado', 'Traslado', 'Capacitación de marca']

export interface Solicitud {
  evento: string
  desde: string
  hasta: string
  ciudad: string
  jornada: string
  extras: string[]
  notas: string
}

export const SOLICITUD_VACIA: Solicitud = { evento: '', desde: '', hasta: '', ciudad: '', jornada: '', extras: [], notas: '' }

/** 2026-03-05 -> 5 de marzo de 2026 (sin pasar por la zona horaria). */
export function fechaLarga(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return ''
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('es', { dateStyle: 'long', timeZone: 'UTC' })
}

/** Mensaje para WhatsApp o correo: solo las líneas con dato. */
export function mensajeCasting(talents: Talent[], s: Solicitud): string {
  // Escritas al revés (el navegador no lo impide), se envían en orden.
  const [inicio, fin] = s.desde && s.hasta && s.hasta < s.desde ? [s.hasta, s.desde] : [s.desde, s.hasta]
  const desde = fechaLarga(inicio)
  const hasta = fin !== inicio ? fechaLarga(fin) : ''
  const detalles = [
    ['Evento', s.evento],
    ['Fecha', desde && hasta ? `del ${desde} al ${hasta}` : desde || (hasta && `hasta el ${hasta}`)],
    ['Ciudad', s.ciudad.trim()],
    ['Jornada', s.jornada],
    ['Extras', s.extras.join(', ')],
    ['Notas', s.notas.trim()],
  ].filter(([, value]) => value)
  return [
    talents.length ? 'Hola, quiero cotizar este casting:' : 'Hola, quiero solicitar un casting.',
    ...talents.map((t) => `- ${t.nombre} (${t.codigo})`),
    ...(talents.length ? ['', `Ver la selección: ${shareUrl(talents.map((t) => t.codigo))}`] : []),
    ...(detalles.length ? [''] : []),
    ...detalles.map(([label, value]) => `${label}: ${value}`),
  ].join('\n')
}
