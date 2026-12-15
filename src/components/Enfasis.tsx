import { conEnfasis } from '../lib/texto'

/** "Talento que define tu *próximo evento*": lo que va entre asteriscos, en cursiva. */
export default function Enfasis({ children }: { children: string }) {
  return conEnfasis(children).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part))
}
