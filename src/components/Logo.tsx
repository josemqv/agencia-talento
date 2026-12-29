import { uploadUrl } from '../lib/media'
import { useAgency, useSite } from './site'

/** Logo de la agencia o, si no hay, su nombre compuesto en serif. */
export default function Logo({ className = '', height = 'h-8' }: { className?: string; height?: string }) {
  const { settings } = useSite()
  const agency = useAgency()
  return settings?.logo ? (
    <img src={uploadUrl(settings.logo)} alt={agency} className={`${height} w-auto max-w-full object-contain object-left ${className}`} />
  ) : (
    <span className={`font-serif leading-none font-semibold tracking-tight ${className}`}>{agency}</span>
  )
}
