import { Link } from 'react-router'
import { photosMainFirst, uploadUrl } from '../lib/media'
import type { Talent } from '../lib/types'
import FavoriteButton from './FavoriteButton'
import Silhouette from './Silhouette'

/** Ficha del catálogo: la foto manda, debajo nombre y datos. */
function TalentCard({ talent }: { talent: Talent }) {
  const photo = photosMainFirst(talent.fotos)[0]
  return (
    <Link to={`/modelo/${talent.slug}`} className="group block">
      {photo ? (
        <img src={uploadUrl(photo.archivo)} alt="" loading="lazy" className="aspect-3/4 w-full bg-fondo object-cover" />
      ) : (
        <Silhouette className="aspect-3/4 w-full" />
      )}
      <span className="nombre mt-2 block text-lg group-hover:underline">{talent.nombre}</span>
      <span className="flex flex-wrap gap-x-4 text-sm text-grafito">
        {talent.ciudad && <span>{talent.ciudad}</span>}
        {talent.provincia && talent.provincia !== talent.ciudad && <span>{talent.provincia}</span>}
        {talent.estatura && <span>{talent.estatura} cm</span>}
      </span>
    </Link>
  )
}

export default function TalentGrid({ talents }: { talents: Talent[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
      {talents.map((talent) => (
        <li key={talent.id} className="relative">
          <TalentCard talent={talent} />
          <FavoriteButton talent={talent} className="absolute top-2 right-2" />
        </li>
      ))}
    </ul>
  )
}
