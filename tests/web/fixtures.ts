import type { Category, Service, Settings, Talent } from '../../src/lib/types'

export const settings: Settings = {
  nombre_agencia: 'Agencia Prueba',
  logo: null,
  whatsapp: '+52 55 1234 5678',
  correo: 'hola@prueba.mx',
  telefono: '55 1234 5678',
  direccion: 'Ciudad de México',
  instagram: 'https://instagram.com/prueba',
  facebook: '',
  tiktok: '',
  hero_titulo: 'Personas para tu evento',
  hero_texto: 'Edecanes y modelos.',
  sobre_texto: 'Somos una agencia.',
  metricas: [{ etiqueta: 'Eventos', valor: '120' }],
  mostrar_tarifas: false,
  faqs: [{ id: 1, pregunta: '¿Cómo cotizo?', respuesta: 'Escríbenos.', orden: 1 }],
}

export const categories: Category[] = [
  { id: 1, nombre: 'Edecanes', slug: 'edecanes', orden: 1, visible: true },
  { id: 2, nombre: 'Modelos', slug: 'modelos', orden: 2, visible: true },
]

export const ana: Talent = {
  id: 1,
  codigo: 'ED-01',
  slug: 'ana-mora',
  nombre: 'Ana Mora',
  categoria_id: 1,
  ciudad: 'Puebla',
  estatura: 172,
  provincia: 'San José',
  idiomas: 'Español, Inglés',
  medidas: 'Talla S',
  descripcion: 'Experiencia en congresos.',
  visible: true,
  orden: 1,
  fotos: [
    { id: 10, talent_id: 1, archivo: 'talent/ED-01/a.webp', principal: true, orden: 1 },
    { id: 11, talent_id: 1, archivo: 'talent/ED-01/b.webp', principal: false, orden: 2 },
  ],
}

export const luis: Talent = {
  id: 2,
  codigo: 'MO-01',
  slug: 'luis-paz',
  nombre: 'Luis Paz',
  categoria_id: 2,
  ciudad: 'Toluca',
  estatura: null,
  provincia: 'Heredia',
  idiomas: 'Español',
  medidas: '',
  descripcion: '',
  visible: true,
  orden: 2,
  fotos: [],
}

export const services: Service[] = [
  { id: 1, nombre: 'Protocolo VIP', descripcion: 'Atención a invitados.', imagen: null, visible: true, orden: 1 },
]
