import { useState, type DragEvent } from "react";
import { apiSend } from "../lib/api";
import { uploadUrl } from "../lib/media";
import type { Photo } from "../lib/types";
import ImagePicker from "./ImagePicker";
import { ConfirmDialog, ErrorMessage, focusById, PANEL, SMALL } from "./ui";
import { ACCEPT, uploadImage } from "./upload";

interface Props {
  talentId: number;
  name: string;
  initial: Photo[];
}

export default function PhotoManager({ talentId, name, initial }: Props) {
  const [photos, setPhotos] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState<Photo | null>(null);
  const [dropping, setDropping] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);

  async function upload(files: File[]) {
    setErrors([]);
    setBusy(true);
    let done = 0;
    for (const [i, file] of files.entries()) {
      setStatus(`Subiendo foto ${i + 1} de ${files.length}…`);
      try {
        setPhotos(await uploadImage<Photo[]>("talent", file, talentId));
        done++;
      } catch (failure) {
        // El servidor ya nombra el archivo en algunos avisos.
        const message = (failure as Error).message;
        setErrors((previous) => [
          ...previous,
          message.startsWith(`${file.name}: `)
            ? message
            : `${file.name}: ${message}`,
        ]);
      }
    }
    setStatus(
      done === 0
        ? ""
        : done === 1
          ? "Se subió 1 foto."
          : `Se subieron ${done} fotos.`,
    );
    setBusy(false);
  }

  async function change(action: () => Promise<Photo[]>, message: string) {
    if (busy) return false;
    setErrors([]);
    setStatus("");
    setBusy(true);
    try {
      setPhotos(await action());
      setStatus(message);
      return true;
    } catch (failure) {
      setErrors([(failure as Error).message]);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function reorder(from: number, to: number) {
    if (from === to) return;
    const ids = photos.map((p) => p.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    void change(
      () =>
        apiSend<Photo[]>("PUT", "upload.php?action=order", {
          talent_id: talentId,
          ids,
        }),
      `Foto movida a la posición ${to + 1}.`,
    );
  }
  const move = (index: number, delta: -1 | 1) => reorder(index, index + delta);

  // Arrastrar archivos desde el equipo sobre la sección los sube; arrastrar una
  // miniatura sobre otra cambia el orden. Las flechas siguen sirviendo con teclado.
  const carriesFiles = (event: DragEvent) =>
    event.dataTransfer.types.includes("Files");
  function dropFiles(event: DragEvent) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    setDropping(false);
    if (busy) return;
    const accepted = ACCEPT.split(",");
    const files = [...event.dataTransfer.files].filter((file) =>
      accepted.includes(file.type),
    );
    const skipped = event.dataTransfer.files.length - files.length;
    if (files.length > 0) void upload(files);
    if (skipped > 0)
      setErrors([
        `${skipped === 1 ? "Un archivo no es" : `${skipped} archivos no son`} JPG, PNG o WebP.`,
      ]);
  }

  return (
    <section
      id="fotos"
      aria-labelledby="fotos-titulo"
      className={`${PANEL} ${dropping ? "outline-2 outline-offset-2 outline-dashed outline-oro" : ""}`}
      onDragOver={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDropping(false);
      }}
      onDrop={dropFiles}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="fotos-titulo" tabIndex={-1} className="nombre text-xl">
          Fotos
        </h2>
        <ImagePicker
          label="Añadir fotos"
          multiple
          disabled={busy}
          onFiles={upload}
        />
      </div>
      <p className="mt-2 text-sm text-piedra">
        JPG, PNG o WebP de hasta 8 MB cada una; también puedes arrastrarlas aquí
        desde tu equipo. Arrastra una miniatura sobre otra para cambiar el
        orden. La foto principal es la portada del perfil.
      </p>
      <p role="status" className="mt-2 font-semibold">
        {status}
      </p>
      <ErrorMessage>
        {errors.length > 0 &&
          errors.map((message, i) => <p key={i}>{message}</p>)}
      </ErrorMessage>

      {photos.length === 0 ? (
        <p className="mt-3">Este perfil todavía no tiene fotos.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => {
            const n = index + 1;
            const first = index === 0;
            const last = index === photos.length - 1;
            return (
              <li
                key={photo.id}
                className={`flex flex-col gap-2 ${dragged === index ? "opacity-50" : ""}`}
                draggable={!busy}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  // Firefox no inicia el arrastre si no hay datos en la transferencia.
                  event.dataTransfer.setData("text/plain", String(photo.id));
                  setDragged(index);
                }}
                onDragEnd={() => setDragged(null)}
                onDragOver={(event) => {
                  if (dragged === null) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  if (dragged === null) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setDragged(null);
                  reorder(dragged, index);
                }}
              >
                <img
                  src={uploadUrl(photo.archivo, 600)}
                  alt={`Foto ${n} de ${name}`}
                  className="aspect-3/4 w-full cursor-grab bg-papel object-cover object-top"
                  draggable={false}
                />
                {/* Un solo botón en los dos estados, para que no se pierda el foco. */}
                <button
                  type="button"
                  className={`${SMALL} ${photo.principal ? "bg-papel aria-disabled:opacity-100" : "btn-linea"}`}
                  aria-label={
                    photo.principal
                      ? `Principal: foto ${n}`
                      : `Hacer principal la foto ${n}`
                  }
                  aria-disabled={photo.principal || busy}
                  onClick={() =>
                    !photo.principal &&
                    change(
                      () =>
                        apiSend<Photo[]>(
                          "PUT",
                          `upload.php?action=primary&id=${photo.id}`,
                        ),
                      "Foto principal cambiada.",
                    )
                  }
                >
                  {photo.principal ? "Principal" : "Hacer principal"}
                </button>
                <div className="flex flex-wrap justify-center gap-1">
                  <button
                    type="button"
                    className="btn btn-linea size-11 shrink-0 p-0"
                    aria-label={`Mover la foto ${n} antes`}
                    aria-disabled={first || busy}
                    onClick={() => !first && move(index, -1)}
                  >
                    <span aria-hidden="true">←</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-linea size-11 shrink-0 p-0"
                    aria-label={`Mover la foto ${n} después`}
                    aria-disabled={last || busy}
                    onClick={() => !last && move(index, 1)}
                  >
                    <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    className={`${SMALL} text-rojo underline`}
                    aria-label={`Eliminar la foto ${n}`}
                    aria-disabled={busy}
                    onClick={() => !busy && setDoomed(photo)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {doomed && (
        <ConfirmDialog
          title="¿Eliminar esta foto?"
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null);
            void change(
              () => apiSend<Photo[]>("DELETE", `upload.php?id=${doomed.id}`),
              "Foto eliminada.",
            ).then((done) => done && focusById("fotos-titulo"));
          }}
        >
          <img
            src={uploadUrl(doomed.archivo)}
            alt="Foto que se va a eliminar"
            className="h-40 w-30 object-cover"
          />
          <p className="mt-3">No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
