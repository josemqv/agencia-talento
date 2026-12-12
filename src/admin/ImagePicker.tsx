import { ACCEPT } from './upload'

interface Props {
  id?: string
  label: string
  multiple?: boolean
  disabled?: boolean
  onFiles: (files: File[]) => void
}

/** Selector de imágenes con aspecto de botón; el input sigue siendo accesible con teclado. */
export default function ImagePicker({ id, label, multiple, disabled, onFiles }: Props) {
  return (
    <label className="btn btn-cobalto cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-cobalto has-aria-disabled:cursor-not-allowed has-aria-disabled:opacity-45">
      {label}
      <input
        id={id}
        type="file"
        className="sr-only"
        accept={ACCEPT}
        multiple={multiple}
        // aria-disabled y no disabled: el foco se queda en el selector mientras sube.
        aria-disabled={disabled}
        onClick={(event) => disabled && event.preventDefault()}
        onChange={(event) => {
          if (disabled) return
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          if (files.length > 0) onFiles(files)
        }}
      />
    </label>
  )
}
