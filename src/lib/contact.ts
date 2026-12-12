/** Solo los dígitos: wa.me no admite espacios, `+` ni paréntesis. */
export const soloDigitos = (numero: string): string => numero.replace(/\D/g, '')

export function whatsappUrl(numero: string, mensaje: string): string {
  return `https://wa.me/${soloDigitos(numero)}?text=${encodeURIComponent(mensaje)}`
}

export function mailtoUrl(correo: string, asunto: string, mensaje: string): string {
  // En mailto: los espacios van como %20 (no `+`) y los saltos de línea como CRLF.
  const to = encodeURIComponent(correo).replaceAll('%40', '@')
  const body = encodeURIComponent(mensaje.replace(/\r?\n/g, '\r\n'))
  return `mailto:${to}?subject=${encodeURIComponent(asunto)}&body=${body}`
}
