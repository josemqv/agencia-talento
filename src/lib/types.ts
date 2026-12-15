// Datos que devuelve la API (contrato completo en docs/api.md).
// Los campos usan los mismos nombres que las columnas de database/schema.sql.

export interface Category {
  id: number
  nombre: string
  slug: string
  orden: number
  visible: boolean
}

export interface Photo {
  id: number
  talent_id: number
  /** Ruta relativa a uploads/ o, en los datos de ejemplo, https://. Ver uploadUrl(). */
  archivo: string
  principal: boolean
  orden: number
}

/** Datos privados (tabla talent_private): solo llegan con sesión de administrador. */
export interface Contacto {
  telefono: string
  email: string
}

export interface Talent {
  id: number
  /** No se puede cambiar después de crear. */
  codigo: string
  slug: string
  nombre: string
  /** Puede ser una categoría oculta, ausente de la lista pública de categorías. */
  categoria_id: number | null
  ciudad: string
  /** En centímetros. */
  estatura: number | null
  provincia: string
  /** Separados por comas. */
  idiomas: string
  medidas: string
  genero: string
  talla: string
  calzado: string
  ojos: string
  cabello: string
  /** Separadas por comas. */
  especialidades: string
  experiencia: string
  /** Disponible para viajar. */
  viaja: boolean
  /** Aparece en la portada. */
  destacado: boolean
  descripcion: string
  /** Ausente en respuestas públicas si `mostrar_tarifas` es false. */
  tarifa?: string
  visible: boolean
  orden: number
  /** Ordenadas por `orden`. */
  fotos: Photo[]
  /** Solo con sesión y `?admin=1`, y en las respuestas de escritura. */
  contacto?: Contacto
}

export interface Service {
  id: number
  nombre: string
  descripcion: string
  inclusiones: string[]
  /** Ausente en respuestas públicas si `mostrar_tarifas` es false. */
  tarifa?: string
  /** Ruta relativa a uploads/. */
  imagen: string | null
  visible: boolean
  orden: number
}

/** Trabajo realizado, en la galería. */
export interface Evento {
  id: number
  nombre: string
  /** Ruta relativa a uploads/. */
  imagen: string | null
  visible: boolean
  orden: number
}

export interface Faq {
  id: number
  pregunta: string
  respuesta: string
  orden: number
}

export interface Metrica {
  etiqueta: string
  valor: string
}

export interface Settings {
  nombre_agencia: string
  /** Ruta relativa a uploads/. */
  logo: string | null
  whatsapp: string
  correo: string
  telefono: string
  direccion: string
  instagram: string
  facebook: string
  tiktok: string
  /** Las palabras entre *asteriscos* van en cursiva. */
  hero_titulo: string
  hero_texto: string
  hero_imagen: string | null
  sobre_texto: string
  metricas: Metrica[]
  mostrar_tarifas: boolean
  /** Sectores atendidos, separados por comas. */
  sectores: string
  privacidad: string
  terminos: string
  seo_titulo: string
  seo_descripcion: string
  /** G-… (Analytics 4) o GTM-… (Tag Manager). */
  ga4_id: string
  pixel_id: string
  faqs: Faq[]
}

export interface AuthState {
  authenticated: boolean
  /** true si aún no hay ningún administrador: mostrar la pantalla de instalación. */
  needs_setup: boolean
  csrf: string
}

export interface ApiError {
  error: string
}
