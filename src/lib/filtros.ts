import { lista } from './texto'
import type { Talent } from './types'

/** Sin tildes ni mayúsculas, para buscar. */
export const plano = (text: string) => text.normalize('NFD').replace(/\p{Mn}+/gu, '').toLowerCase().trim()

export const idiomasDe = (talent: Talent) => lista(talent.idiomas)
export const especialidadesDe = (talent: Talent) => lista(talent.especialidades)

/** Valores presentes, sin repetir y en orden. */
export function opciones(values: string[]): string[] {
  const unique = new Map(values.filter(Boolean).map((value) => [plano(value), value.trim()]))
  return [...unique.values()].sort((a, b) => a.localeCompare(b, 'es'))
}

export interface Filtros {
  buscar: string
  genero: string
  provincia: string
  idioma: string
  especialidad: string
  estatura: number
}

const incluye = (values: string[], wanted: string) => values.some((value) => plano(value) === plano(wanted))

export function filtrar(talents: Talent[], filtros: Filtros): Talent[] {
  const { buscar, genero, provincia, idioma, especialidad, estatura } = filtros
  return talents.filter(
    (t) =>
      (!buscar || plano(`${t.nombre} ${t.codigo}`).includes(plano(buscar))) &&
      (!genero || plano(t.genero) === plano(genero)) &&
      (!provincia || plano(t.provincia) === plano(provincia)) &&
      (!idioma || incluye(idiomasDe(t), idioma)) &&
      (!especialidad || incluye(especialidadesDe(t), especialidad)) &&
      (!estatura || (t.estatura ?? 0) >= estatura),
  )
}
