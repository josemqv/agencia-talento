import {
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { ErrorState, Loading } from "../components/States";
import { apiSend } from "../lib/api";
import { uploadUrl } from "../lib/media";
import type { Settings as SiteSettings } from "../lib/types";
import { useResource } from "../lib/useResource";
import ImagePicker from "./ImagePicker";
import {
  Checkbox,
  ConfirmDialog,
  ErrorMessage,
  MoveButtons,
  PageTitle,
  PANEL,
  SMALL,
  Success,
  TextArea,
  TextField,
  useFocusNext,
} from "./ui";
import { useUnsavedWarning } from "./unsaved";
import { uploadImage } from "./upload";

type TextKey = Exclude<
  keyof SiteSettings,
  "logo" | "hero_imagen" | "metricas" | "faqs" | "mostrar_tarifas"
>;
type ImageKey = "logo" | "hero_imagen";

const TABS = [
  ["identidad", "Identidad y contacto"],
  ["portada", "Portada y cifras"],
  ["textos", "Preguntas y legales"],
  ["seo", "SEO, analítica y respaldo"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Filas con una clave local: los id de las preguntas cambian al guardar. */
let nextKey = 0;
const keyed = <T,>(row: T) => ({ ...row, key: ++nextKey });

function move<T>(rows: T[], index: number, delta: number): T[] {
  const next = [...rows];
  const [row] = next.splice(index, 1);
  next.splice(index + delta, 0, row);
  return next;
}

/** Al quitar una fila, el foco pasa al "Quitar" de la vecina o, sin filas, a "Añadir". */
function removeRow<T extends { key: number }>(
  rows: T[],
  index: number,
  prefix: string,
  focusNext: (id: string) => void,
) {
  const rest = rows.filter((_, i) => i !== index);
  const neighbour = rest[Math.min(index, rest.length - 1)];
  focusNext(
    neighbour ? `quitar-${prefix}-${neighbour.key}` : `anadir-${prefix}`,
  );
  return rest;
}

function Form({ settings }: { settings: SiteSettings }) {
  const [values, setValues] = useState(settings);
  const [metrics, setMetrics] = useState(() =>
    settings.metricas.map((m) => keyed(m)),
  );
  const [faqs, setFaqs] = useState(() =>
    settings.faqs.map((f) =>
      keyed({ pregunta: f.pregunta, respuesta: f.respuesta }),
    ),
  );
  const [images, setImages] = useState<Record<ImageKey, string | null>>({
    logo: settings.logo,
    hero_imagen: settings.hero_imagen,
  });
  const [imageError, setImageError] = useState<Record<ImageKey, string>>({
    logo: "",
    hero_imagen: "",
  });
  const [removing, setRemoving] = useState<ImageKey | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("identidad");
  const formRef = useRef<HTMLFormElement>(null);

  const focusNext = useFocusNext();

  // Lo que se envía al guardar (el logo va aparte).
  const {
    logo: _logo,
    hero_imagen: _hero,
    metricas: _metricas,
    faqs: _faqs,
    ...rest
  } = values;
  const payload = {
    ...rest,
    metricas: metrics.map(({ etiqueta, valor }) => ({ etiqueta, valor })),
    faqs: faqs.map(({ pregunta, respuesta }) => ({ pregunta, respuesta })),
  };
  const [baseline, setBaseline] = useState(() => JSON.stringify(payload));
  useUnsavedWarning(JSON.stringify(payload) !== baseline);

  const touch = () => setSaved("");
  const bind = (key: TextKey) => ({
    value: values[key],
    onChange: (value: string) => {
      touch();
      setValues((previous) => ({ ...previous, [key]: value }));
    },
  });

  // Las imágenes se guardan al momento; solo se actualiza la imagen, no el resto del formulario.
  async function changeImage(
    key: ImageKey,
    action: () => Promise<SiteSettings>,
  ) {
    if (busy) return;
    setImageError((previous) => ({ ...previous, [key]: "" }));
    setBusy(true);
    try {
      const updated = await action();
      setImages((previous) => ({ ...previous, [key]: updated[key] }));
    } catch (failure) {
      setImageError((previous) => ({
        ...previous,
        [key]: (failure as Error).message,
      }));
    }
    setBusy(false);
  }

  const imageSection = (
    key: ImageKey,
    heading: string,
    help: string,
    noun: string,
  ) => {
    const current = images[key];
    const selector = `selector-${key}`;
    return (
      <section className={`${group} justify-items-start`}>
        {title(heading)}
        <p className="text-sm text-piedra">{help}</p>
        {current && (
          <img
            src={uploadUrl(current)}
            alt={`${noun} actual`}
            className={
              key === "logo"
                ? "max-h-24 max-w-full"
                : "aspect-[3/4] max-h-72 w-auto object-cover object-top"
            }
          />
        )}
        <ImagePicker
          id={selector}
          label={
            current
              ? `Cambiar ${noun.toLowerCase()}`
              : `Subir ${noun.toLowerCase()}`
          }
          disabled={busy}
          onFiles={([file]) =>
            changeImage(key, () =>
              uploadImage<SiteSettings>(key === "logo" ? "logo" : "hero", file),
            )
          }
        />
        {current && (
          <button
            type="button"
            className={`${SMALL} text-rojo underline`}
            aria-disabled={busy}
            onClick={() => !busy && setRemoving(key)}
          >
            Quitar {noun.toLowerCase()}
          </button>
        )}
        <ErrorMessage>{imageError[key]}</ErrorMessage>
      </section>
    );
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setSaved("");
    setBusy(true);
    try {
      await apiSend("PUT", "settings.php", payload);
      setBaseline(JSON.stringify(payload));
      setSaved("Ajustes guardados.");
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  }

  const group = `${PANEL} grid gap-4`;
  const title = (text: string) => <h2 className="nombre text-xl">{text}</h2>;

  // Un campo obligatorio vacío en otra pestaña no se puede señalar: se abre su pestaña antes.
  function checkHidden(event: MouseEvent) {
    const invalid = formRef.current?.querySelector<HTMLElement>(":invalid");
    const panel = invalid?.closest<HTMLElement>("[role=tabpanel]");
    if (!invalid || !panel?.hidden) return;
    event.preventDefault();
    setTab(panel.dataset.tab as Tab);
    requestAnimationFrame(() => formRef.current?.reportValidity());
  }

  function tabKeys(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const edge = { Home: 0, End: TABS.length - 1 }[event.key];
    if (step === undefined && edge === undefined) return;
    event.preventDefault();
    const current = TABS.findIndex(([id]) => id === tab);
    const next = TABS[edge ?? (current + step! + TABS.length) % TABS.length][0];
    setTab(next);
    document.getElementById(`pestana-${next}`)?.focus();
  }

  const panel = (id: Tab, children: ReactNode) => (
    <div
      role="tabpanel"
      id={`panel-${id}`}
      aria-labelledby={`pestana-${id}`}
      data-tab={id}
      hidden={tab !== id}
      className="grid gap-4"
    >
      {children}
    </div>
  );

  return (
    <div className="grid gap-4">
      <div
        role="tablist"
        aria-label="Secciones de ajustes"
        className="grid grid-cols-2 gap-x-1 border-b border-borde sm:flex"
        onKeyDown={tabKeys}
      >
        {TABS.map(([id, label]) => (
          <button
            key={id}
            id={`pestana-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`min-h-11 border-b-2 px-3 text-left text-sm font-semibold sm:shrink-0 sm:whitespace-nowrap ${tab === id ? "border-tinta text-tinta" : "border-transparent text-piedra hover:text-tinta"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <form ref={formRef} onSubmit={submit} className="grid gap-4">
        {panel(
          "identidad",
          <>
            {imageSection(
              "logo",
              "Logo",
              "Sin logo se muestra el nombre de la agencia. Se guarda al elegirlo.",
              "Logo",
            )}
            <section className={group}>
              {title("Agencia y contacto")}
              <TextField
                label="Nombre de la agencia"
                {...bind("nombre_agencia")}
                maxLength={120}
              />
              <TextField
                label="WhatsApp"
                type="tel"
                hint="Con código de país, por ejemplo +52 55 1234 5678. Vacío: no se muestra el botón de WhatsApp."
                {...bind("whatsapp")}
                maxLength={30}
              />
              <TextField
                label="Correo para cotizaciones"
                type="email"
                hint="Vacío: no se muestra el botón de correo."
                {...bind("correo")}
                maxLength={190}
              />
              <TextField
                label="Teléfono de la agencia"
                type="tel"
                {...bind("telefono")}
                maxLength={30}
              />
              <TextField
                label="Dirección"
                {...bind("direccion")}
                maxLength={190}
              />
            </section>
            <section className={group}>
              {title("Redes sociales")}
              <p className="text-sm text-piedra">
                Pega la dirección completa, que empiece por https://. Las vacías
                no se muestran.
              </p>
              <TextField
                label="Instagram"
                type="url"
                {...bind("instagram")}
                maxLength={255}
              />
              <TextField
                label="Facebook"
                type="url"
                {...bind("facebook")}
                maxLength={255}
              />
              <TextField
                label="TikTok"
                type="url"
                {...bind("tiktok")}
                maxLength={255}
              />
            </section>
            <section className={group}>
              {title("Tarifas")}
              <Checkbox
                label="Mostrar las tarifas en la web"
                checked={values.mostrar_tarifas}
                onChange={(mostrar_tarifas) => {
                  touch();
                  setValues((previous) => ({ ...previous, mostrar_tarifas }));
                }}
              />
              <p className="text-sm text-piedra">
                Si está desmarcado, los visitantes no ven ninguna tarifa.
              </p>
            </section>
          </>,
        )}
        {panel(
          "portada",
          <>
            {imageSection(
              "hero_imagen",
              "Foto de portada",
              "Foto vertical a pantalla completa en la portada (mejor de 1600 px de alto o más). Sin foto se usa la primera de Eventos. Se guarda al elegirla.",
              "Foto",
            )}

            <section className={group}>
              {title("Textos de la web")}
              <TextField
                label="Título de portada"
                {...bind("hero_titulo")}
                maxLength={160}
              />
              <TextArea
                label="Texto de portada"
                {...bind("hero_texto")}
                maxLength={5000}
              />
              <TextArea
                label="Sobre nosotros"
                {...bind("sobre_texto")}
                maxLength={5000}
              />
              <TextArea
                label="Sectores atendidos"
                hint="Separados por comas, por ejemplo: Automotriz, Farmacéutica, Moda. Se muestran en la cinta de la portada."
                {...bind("sectores")}
                maxLength={500}
                rows={2}
              />
            </section>
            <section className={group}>
              {title("Cifras destacadas")}
              <p className="text-sm text-piedra">
                Por ejemplo «Eventos atendidos» y «300». Máximo 12.
              </p>
              {metrics.map((metric, i) => {
                const update =
                  (field: "etiqueta" | "valor") => (value: string) => {
                    touch();
                    setMetrics(
                      metrics.map((m) =>
                        m.key === metric.key ? { ...m, [field]: value } : m,
                      ),
                    );
                  };
                return (
                  <div
                    key={metric.key}
                    className="flex flex-wrap items-end gap-3 border-t border-borde pt-3"
                  >
                    <div className="min-w-32 flex-1">
                      <TextField
                        label={`Cifra ${i + 1}`}
                        value={metric.valor}
                        onChange={update("valor")}
                        required
                        maxLength={20}
                      />
                    </div>
                    <div className="min-w-48 flex-2">
                      <TextField
                        label={`Qué cuenta la cifra ${i + 1}`}
                        value={metric.etiqueta}
                        onChange={update("etiqueta")}
                        required
                        maxLength={60}
                      />
                    </div>
                    <MoveButtons
                      name={`la cifra ${i + 1}`}
                      index={i}
                      total={metrics.length}
                      onMove={(d) => setMetrics(move(metrics, i, d))}
                    />
                    <button
                      id={`quitar-cifra-${metric.key}`}
                      type="button"
                      className={`${SMALL} text-rojo underline`}
                      aria-label={`Quitar la cifra ${i + 1}`}
                      onClick={() =>
                        setMetrics(removeRow(metrics, i, "cifra", focusNext))
                      }
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
              <div>
                <button
                  id="anadir-cifra"
                  type="button"
                  className="btn btn-linea"
                  aria-disabled={metrics.length >= 12}
                  onClick={() =>
                    metrics.length < 12 &&
                    setMetrics([...metrics, keyed({ etiqueta: "", valor: "" })])
                  }
                >
                  Añadir cifra
                </button>
              </div>
            </section>
          </>,
        )}
        {panel(
          "textos",
          <>
            <section className={group}>
              {title("Preguntas frecuentes")}
              {faqs.map((faq, i) => {
                const update =
                  (field: "pregunta" | "respuesta") => (value: string) => {
                    touch();
                    setFaqs(
                      faqs.map((f) =>
                        f.key === faq.key ? { ...f, [field]: value } : f,
                      ),
                    );
                  };
                return (
                  <div
                    key={faq.key}
                    className="grid gap-3 border-t border-borde pt-3"
                  >
                    <TextField
                      label={`Pregunta ${i + 1}`}
                      value={faq.pregunta}
                      onChange={update("pregunta")}
                      required
                      maxLength={255}
                    />
                    <TextArea
                      label={`Respuesta ${i + 1}`}
                      value={faq.respuesta}
                      onChange={update("respuesta")}
                      required
                      maxLength={5000}
                      rows={3}
                    />
                    <div className="flex gap-3">
                      <MoveButtons
                        name={`la pregunta ${i + 1}`}
                        index={i}
                        total={faqs.length}
                        onMove={(d) => setFaqs(move(faqs, i, d))}
                      />
                      <button
                        id={`quitar-pregunta-${faq.key}`}
                        type="button"
                        className={`${SMALL} text-rojo underline`}
                        aria-label={`Quitar la pregunta ${i + 1}`}
                        onClick={() =>
                          setFaqs(removeRow(faqs, i, "pregunta", focusNext))
                        }
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                );
              })}
              <div>
                <button
                  id="anadir-pregunta"
                  type="button"
                  className="btn btn-linea"
                  aria-disabled={faqs.length >= 50}
                  onClick={() =>
                    faqs.length < 50 &&
                    setFaqs([...faqs, keyed({ pregunta: "", respuesta: "" })])
                  }
                >
                  Añadir pregunta
                </button>
              </div>
            </section>
            <section className={group}>
              {title("Textos legales")}
              <p className="text-sm text-piedra">
                Se muestran en las páginas de Privacidad y Términos. Separa los
                párrafos con una línea en blanco.
              </p>
              <TextArea
                label="Aviso de privacidad"
                {...bind("privacidad")}
                maxLength={60000}
                rows={8}
              />
              <TextArea
                label="Términos y condiciones"
                {...bind("terminos")}
                maxLength={60000}
                rows={8}
              />
            </section>
          </>,
        )}
        {panel(
          "seo",
          <>
            <section className={group}>
              {title("Buscadores y analítica")}
              <TextField
                label="Título para buscadores"
                hint="Lo que aparece en Google como título de la portada. Vacío: el nombre de la agencia."
                {...bind("seo_titulo")}
                maxLength={70}
              />
              <TextArea
                label="Descripción para buscadores"
                hint="Una o dos frases; máximo 200 caracteres."
                {...bind("seo_descripcion")}
                maxLength={200}
                rows={2}
              />
              <TextField
                label="Google Analytics 4 o Tag Manager"
                hint="Por ejemplo G-XXXXXXXXXX o GTM-XXXXXXX. Vacío: sin analítica."
                {...bind("ga4_id")}
                maxLength={20}
              />
              <TextField
                label="Meta Pixel"
                hint="Solo los números del identificador. Vacío: sin pixel."
                {...bind("pixel_id")}
                maxLength={20}
              />
            </section>
            <section className={`${PANEL} grid gap-3 justify-items-start`}>
              {title("Respaldo")}
              <p className="text-sm text-piedra">
                Descarga una copia de todos los datos del panel (sin las fotos,
                que se respaldan con el hosting). Guárdala en un lugar seguro:
                contiene datos personales.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  className="btn btn-tinta"
                  href="/api/backup.php?formato=sql"
                  download
                >
                  Descargar respaldo completo (SQL)
                </a>
                <a
                  className="btn btn-linea"
                  href="/api/backup.php?formato=json"
                  download
                >
                  Descargar en JSON
                </a>
              </div>
            </section>
          </>,
        )}

        <ErrorMessage>{error}</ErrorMessage>
        <Success>{saved}</Success>
        <div>
          <button
            type="submit"
            className="btn btn-tinta w-full sm:w-auto"
            aria-disabled={busy}
            onClick={checkHidden}
          >
            Guardar cambios
          </button>
        </div>
      </form>

      {removing && (
        <ConfirmDialog
          title={
            removing === "logo"
              ? "¿Quitar el logo?"
              : "¿Quitar la foto de portada?"
          }
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const key = removing;
            setRemoving(null);
            void changeImage(key, async () => {
              const updated = await apiSend<SiteSettings>(
                "PUT",
                "settings.php",
                { [key]: null },
              );
              focusNext(`selector-${key}`);
              return updated;
            });
          }}
        >
          <p>El archivo se borra del sitio. No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default function Settings() {
  const settings = useResource<SiteSettings>("settings.php");
  return (
    <>
      <PageTitle>Ajustes</PageTitle>
      {settings.error ? (
        <ErrorState
          message={settings.error.message}
          onRetry={settings.reload}
        />
      ) : !settings.data ? (
        <Loading />
      ) : (
        <Form settings={settings.data} />
      )}
    </>
  );
}
