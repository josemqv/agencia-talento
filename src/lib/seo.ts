// Título, descripción, canónica, Open Graph y datos estructurados de cada ruta. Al
// entrar, public/modelo.php ya envía estas etiquetas (buscadores y WhatsApp no
// ejecutan la aplicación); aquí se actualizan al navegar, sin duplicarlas.
import { useEffect } from 'react'
import { uploadUrl } from './media'
import type { Faq, Service, Settings } from './types'

/** Los mismos textos que PAGES en public/api/lib/site.php. */
export const PAGES = {
  '/catalogo': ['Catálogo de talento', 'Modelos, edecanes y personal de protocolo. Filtra por categoría, ciudad, estatura e idiomas y arma tu casting.'],
  '/servicios': ['Servicios para eventos', 'Edecanes, modelos, protocolo y activaciones de marca para eventos corporativos. Solicita tu cotización.'],
  '/agencia': ['La agencia', 'Conoce la agencia: cómo seleccionamos al talento y los eventos en los que hemos trabajado.'],
  '/postulate': ['Postúlate como modelo o edecán', 'Envía tus datos para formar parte del catálogo de la agencia.'],
  '/privacidad': ['Política de privacidad', 'Cómo tratamos los datos personales.'],
  '/terminos': ['Términos y condiciones', 'Condiciones de uso del sitio y de contratación.'],
} as const

export interface Seo {
  title: string
  description?: string
  /** Ruta canónica; sin ella, la página no se indexa. */
  path?: string
  /** Como se guarda: ruta de uploads/ o https://. */
  image?: string | null
  type?: 'website' | 'profile'
  siteName: string
}

const absolute = (archivo: string, width?: number) => new URL(uploadUrl(archivo, width), window.location.origin).href

function upsert(selector: string, tag: 'meta' | 'link', attributes: Record<string, string> | null) {
  const found = document.head.querySelector(selector)
  if (!attributes) return found?.remove()
  const element = found ?? document.head.appendChild(document.createElement(tag))
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
}

const meta = (key: 'name' | 'property', name: string, content: string | undefined) =>
  upsert(`meta[${key}="${name}"]`, 'meta', content ? { [key]: name, content } : null)

/** Primeros 160 caracteres, como summary() en el servidor. */
export const resumen = (text: string) => {
  const clean = [...text.replace(/\s+/g, ' ').trim()]
  return clean.length > 160 ? `${clean.slice(0, 159).join('').trimEnd()}…` : clean.join('')
}

export function applySeo({ title, description, path, image, type = 'website', siteName }: Seo) {
  const url = path && window.location.origin + path
  const photo = image ? absolute(image, 1200) : undefined
  document.title = title
  meta('name', 'description', description)
  meta('name', 'robots', path ? undefined : 'noindex')
  upsert('link[rel="canonical"]', 'link', url ? { rel: 'canonical', href: url } : null)
  meta('property', 'og:type', type)
  meta('property', 'og:site_name', siteName)
  meta('property', 'og:title', title)
  meta('property', 'og:description', description)
  meta('property', 'og:url', url)
  meta('property', 'og:image', photo)
  // Medidas y formato eran de la foto que envió el servidor.
  for (const detail of ['type', 'width', 'height', 'alt']) meta('property', `og:image:${detail}`, undefined)
  meta('name', 'twitter:card', photo ? 'summary_large_image' : 'summary')
  meta('name', 'twitter:title', title)
  meta('name', 'twitter:description', description)
  meta('name', 'twitter:image', photo)
}

/** Añade un bloque JSON-LD mientras el componente esté en pantalla. */
export function useJsonLd(id: string, data: object | null) {
  const json = data && JSON.stringify({ '@context': 'https://schema.org', ...data })
  useEffect(() => {
    if (!json) return
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.id = `ld-${id}`
    script.textContent = json
    document.head.append(script)
    return () => script.remove()
  }, [id, json])
}

const agencyId = () => `${window.location.origin}/#agencia`

export function agencyLd(s: Settings, name: string): object {
  const photo = s.hero_imagen ?? s.logo
  return {
    '@type': ['EmploymentAgency', 'LocalBusiness'],
    '@id': agencyId(),
    name,
    url: `${window.location.origin}/`,
    description: s.seo_descripcion || s.hero_texto || undefined,
    logo: s.logo ? absolute(s.logo) : undefined,
    image: photo ? absolute(photo, 1200) : undefined,
    telephone: s.telefono || s.whatsapp || undefined,
    email: s.correo || undefined,
    address: s.direccion || undefined,
    sameAs: [s.instagram, s.facebook, s.tiktok].filter(Boolean),
  }
}

export const servicesLd = (services: Service[]): object => ({
  '@graph': services.map((service) => ({
    '@type': 'Service',
    name: service.nombre,
    description: service.descripcion || undefined,
    image: service.imagen ? absolute(service.imagen, 1200) : undefined,
    provider: { '@id': agencyId() },
  })),
})

export const faqLd = (faqs: Faq[]): object => ({
  '@type': 'FAQPage',
  mainEntity: faqs.map((faq) => ({
    '@type': 'Question',
    name: faq.pregunta,
    acceptedAnswer: { '@type': 'Answer', text: faq.respuesta },
  })),
})
