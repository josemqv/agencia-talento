import type { Talent } from './types'

/** Sin tildes ni mayúsculas, para buscar. */
export const plano = (text: string) => text.normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase().trim()

export const idiomasDe = (talent: Talent) => talent.idiomas.split(',').map((i) => i.trim()).filter(Boolean)

/** Valores presentes, sin repetir y en orden. */
export function opciones(values: string[]): string[] {
  const unique = new Map(values.filter(Boolean).map((value) => [plano(value), value.trim()]))
  return [...unique.values()].sort((a, b) => a.localeCompare(b, 'es'))
}

export interface Filtros {
  buscar: string
  provincia: string
  idioma: string
  estatura: number
}

export function filtrar(talents: Talent[], { buscar, provincia, idioma, estatura }: Filtros): Talent[] {
  return talents.filter(
    (t) =>
      (!buscar || plano(t.nombre).includes(plano(buscar))) &&
      (!provincia || plano(t.provincia) === plano(provincia)) &&
      (!idioma || idiomasDe(t).some((i) => plano(i) === plano(idioma))) &&
      (!estatura || (t.estatura ?? 0) >= estatura),
  )
}
