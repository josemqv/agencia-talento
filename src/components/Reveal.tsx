import { m } from 'framer-motion'
import type { ReactNode } from 'react'

export const SUAVE = [0.22, 1, 0.36, 1] as const

/** Aparece al llegar con el scroll, una sola vez. */
export default function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.8, ease: SUAVE, delay }}
    >
      {children}
    </m.div>
  )
}
