import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'

export const INPUT =
  'mt-1 block w-full min-h-11 rounded-md border border-borde bg-white px-3 py-2 text-base read-only:bg-fondo'
export const PANEL = 'rounded-lg bg-white p-4 sm:p-6'
export const SMALL = 'btn text-sm'

export function PageTitle({ children, actions }: { children: string; actions?: ReactNode }) {
  useEffect(() => {
    document.title = `${children} | Panel`
  }, [children])
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="titular text-3xl">{children}</h1>
      {actions}
    </div>
  )
}

interface FieldProps {
  label: string
  hint?: string
  /** Recibe el id y la descripción que debe llevar el control. */
  children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode
}

export function Field({ label, hint, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-grafito">
          {hint}
        </p>
      )}
    </div>
  )
}

type TextProps = Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'children'> & {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, hint, value, onChange, ...input }: TextProps) {
  return (
    <Field label={label} hint={hint}>
      {(field) => <input {...field} {...input} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

type AreaProps = Omit<ComponentProps<'textarea'>, 'onChange' | 'value' | 'children'> & {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
}

export function TextArea({ label, hint, value, onChange, ...input }: AreaProps) {
  return (
    <Field label={label} hint={hint}>
      {(field) => (
        <textarea rows={4} {...field} {...input} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  )
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 font-semibold">
      <input type="checkbox" className="size-6 accent-cobalto" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** Error de una acción: se anuncia en cuanto aparece. */
export const ErrorMessage = ({ children }: { children: ReactNode }) =>
  children ? (
    <div role="alert" className="rounded-md border-l-8 border-rojo bg-white p-3 font-semibold text-rojo">
      {children}
    </div>
  ) : null

export const Success = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="status" className="rounded-md border-l-8 border-whats bg-white p-3 font-semibold text-whats">
      {children}
    </p>
  ) : null

/** Interruptor visible/oculto. El texto es fijo para que coincida con su nombre accesible. */
export function VisibleSwitch({ name, checked, onToggle }: { name: string; checked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`Visible en la web: ${name}`}
      onClick={onToggle}
      className="group flex min-h-11 items-center gap-2 text-sm font-semibold"
    >
      <span className="flex h-7 w-12 items-center rounded-full bg-grafito p-1 group-aria-checked:justify-end group-aria-checked:bg-cobalto">
        <span className="size-5 rounded-full bg-white" />
      </span>
      <span>Visible</span>
    </button>
  )
}

interface MoveProps {
  /** Completa las etiquetas "Subir …" y "Bajar …". */
  name: string
  index: number
  total: number
  onMove: (delta: -1 | 1) => void
}

/** aria-disabled (y no disabled) para que el botón no pierda el foco al llegar a un extremo. */
export function MoveButtons({ name, index, total, onMove }: MoveProps) {
  const button = (delta: -1 | 1, label: string, symbol: string) => {
    const off = delta === -1 ? index === 0 : index === total - 1
    return (
      <button
        type="button"
        className="btn btn-linea size-11 shrink-0 p-0"
        aria-label={`${label} ${name}`}
        aria-disabled={off}
        onClick={() => !off && onMove(delta)}
      >
        <span aria-hidden="true">{symbol}</span>
      </button>
    )
  }
  return (
    <div className="flex gap-1">
      {button(-1, 'Subir', '↑')}
      {button(1, 'Bajar', '↓')}
    </div>
  )
}

interface ConfirmProps {
  title: string
  children: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmación antes de borrar. El foco empieza en "Cancelar". */
export function ConfirmDialog({ title, children, onConfirm, onCancel }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement as HTMLElement | null
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => {
      dialog.close?.()
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg p-6 text-black backdrop:bg-noche/70"
    >
      <h2 id={titleId} className="nombre text-xl">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" autoFocus className="btn btn-linea" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="btn btn-peligro" onClick={onConfirm}>
          Sí, eliminar
        </button>
      </div>
    </dialog>
  )
}
