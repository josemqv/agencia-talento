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
  /** Ruta relativa a uploads/: la URL es `/uploads/${archivo}`. */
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
  codigo: string
  slug: string
  nombre: string
  categoria_id: number | null
  ciudad: string
  /** En centímetros. */
  estatura: number | null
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
  /** Ausente en respuestas públicas si `mostrar_tarifas` es false. */
  tarifa?: string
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
  hero_titulo: string
  hero_texto: string
  sobre_texto: string
  metricas: Metrica[]
  mostrar_tarifas: boolean
  faqs: Faq[]
}

export interface AuthState {
  authenticated: boolean
  csrf: string
}

export interface ApiError {
  error: string
}
