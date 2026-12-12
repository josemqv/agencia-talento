/** Reglas de la API: entre 10 y 72 caracteres. */
export const PASSWORD_RULES = { type: 'password', required: true, minLength: 10, maxLength: 72, autoComplete: 'new-password' } as const

export const PASSWORD_HINT = 'Entre 10 y 72 caracteres.'

export const MISMATCH = 'Las contraseñas no coinciden.'
