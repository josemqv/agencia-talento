import { describe, expect, it } from 'vitest'
import { mailtoUrl, whatsappUrl } from '../../src/lib/contact'

describe('whatsappUrl', () => {
  it('deja el número solo en dígitos y codifica tildes y &', () => {
    expect(whatsappUrl('+52 (55) 1234-5678', 'Cotización de Ana & Luis')).toBe(
      'https://wa.me/525512345678?text=Cotizaci%C3%B3n%20de%20Ana%20%26%20Luis',
    )
  })
})

describe('mailtoUrl', () => {
  it('codifica asunto y mensaje sin convertir espacios en +', () => {
    expect(mailtoUrl('hola@prueba.mx', 'Cotización & fechas', 'Línea 1\nLínea 2')).toBe(
      'mailto:hola@prueba.mx?subject=Cotizaci%C3%B3n%20%26%20fechas&body=L%C3%ADnea%201%0D%0AL%C3%ADnea%202',
    )
  })

  it('no deja que la dirección añada parámetros', () => {
    expect(mailtoUrl('a?bcc=x@y.mx', 's', 'm')).toContain('mailto:a%3Fbcc%3Dx@y.mx?subject=s')
  })
})
