/** Silueta para quien todavía no tiene foto. */
export default function Silhouette({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={`bg-fondo text-borde ${className}`}>
      <circle cx="150" cy="140" r="58" fill="currentColor" />
      <path d="M40 400c0-105 45-176 110-176s110 71 110 176z" fill="currentColor" />
    </svg>
  )
}
