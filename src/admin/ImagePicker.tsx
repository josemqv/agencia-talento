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
    <label className="btn btn-cobalto cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-cobalto has-disabled:opacity-45">
      {label}
      <input
        id={id}
        type="file"
        className="sr-only"
        accept={ACCEPT}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          if (files.length > 0) onFiles(files)
        }}
      />
    </label>
  )
}
