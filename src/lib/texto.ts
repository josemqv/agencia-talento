/** 176 -> "1.76 m" */
export const metros = (cm: number) => `${(cm / 100).toFixed(2)} m`

/** Elementos de un campo separado por comas. */
export const lista = (text: string) => text.split(',').map((item) => item.trim()).filter(Boolean)

/** Trozos de un título con la cursiva entre *asteriscos*: los impares van en cursiva. */
export const conEnfasis = (text: string) => text.split(/\*([^*]+)\*/)

export interface Bloque {
  titulo?: string
  texto: string
}

/**
 * Texto largo escrito en el panel (privacidad, términos). Los bloques se separan con
 * una línea en blanco; si el primer renglón es corto y sin punto final, es su título.
 */
export function bloques(text: string): Bloque[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first = '', ...rest] = block.split('\n')
      return rest.length > 0 && first.length <= 80 && !/[.,;:]$/.test(first)
        ? { titulo: first, texto: rest.join('\n') }
        : { texto: block }
    })
}
