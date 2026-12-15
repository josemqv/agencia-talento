/** Para quien todavía no tiene foto: sus iniciales sobre papel. */
export default function Monograma({ nombre, className = '' }: { nombre: string; className?: string }) {
  const initials = nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
  return (
    <span aria-hidden="true" className={`@container grid place-items-center bg-linea text-piedra ${className}`}>
      <span className="titular text-[40cqw]">{initials}</span>
    </span>
  )
}
