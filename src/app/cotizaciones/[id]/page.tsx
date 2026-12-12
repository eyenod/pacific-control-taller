import Link from "next/link";
import { esExterno } from "@/lib/externos";
import { notFound, redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { EditorCotizacion } from "@/componentes/EditorCotizacion";
import { documento, faltantes, folioDeCotizacion } from "@/lib/cotizacion/documentos";
import { formatoPesos } from "@/lib/dinero";
import { etiquetaPrecio, listaDePrecios } from "@/lib/precios";
import { abrirCotizacion, aprobarCotizacion, elegirOpcionAccion, guardar, mandarARevision, regresarCotizacion } from "../acciones";
import { nombresOpciones, resultadosPorOpcion, tieneOpciones } from "@/lib/cotizacion/opciones";
import { cotizacionEnviada } from "@/app/prospectos/acciones";

export const dynamic = "force-dynamic";

const ESTADOS = {
  borrador: { t: "Borrador", c: "bg-stone-100 text-stone-700" },
  en_revision: { t: "Esperando a Omar", c: "bg-amber-100 text-amber-900" },
  aprobado: { t: "Aprobada", c: "bg-emerald-100 text-emerald-900" },
  enviado: { t: "Enviada al cliente", c: "bg-sky-100 text-sky-900" },
  anulado: { t: "Anulada", c: "bg-red-50 text-red-800" },
} as const;

export default async function Cotizacion({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; guardado?: string }>;
}) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error, guardado } = await searchParams;
  const db = base();
  const d = documento(db, Number(id));
  if (!d) notFound();
  // Hecho fuera de la app: el documento es el archivo original.
  if (esExterno(d.datos)) redirect(`/archivos/${d.datos.externo.archivo}`);
  const p = db.prepare("SELECT p.id, p.numero, p.descripcion, c.nombre AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?")
    .get(d.proyecto_id) as { id: number; numero: number; descripcion: string; cliente: string | null };
  const ultimo = db.prepare("SELECT evento, detalle FROM bitacora WHERE proyecto_id = ? AND evento LIKE 'cotizacion_%' ORDER BY id DESC LIMIT 1")
    .get(p.id) as { evento: string; detalle: string } | undefined;
  const ultimoRegreso = ultimo?.evento === "cotizacion_regresada" ? ultimo : undefined;
  const editable = d.estado === "borrador" || d.estado === "en_revision";
  const pendientes = faltantes(d.datos);
  const esOmar = usuario.rol === "dueno";
  const estado = ESTADOS[d.estado];

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-6">
        <Link href={`/proyectos/${p.id}`} className="text-sm text-veta hover:text-tinta">← {p.cliente ?? "Proyecto"} · {p.descripcion}</Link>
        <div className="mt-3 mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Cotización <span className="text-pacific tabular-nums">{folioDeCotizacion(p.numero, d)}</span></h1>
          <span className={`rounded-full px-3 py-1 text-sm ${estado.c}`}>{estado.t}</span>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {guardado && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Guardado.</p>}
        {d.estado === "borrador" && ultimoRegreso && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Omar la regresó: “{ultimoRegreso.detalle}”</p>
        )}

        {editable ? (
          <EditorCotizacion inicial={d.datos} guardar={guardar.bind(null, d.id)} puedeEditarPorcentajes={esOmar}
            precios={listaDePrecios(db).map((p) => ({ etiqueta: etiquetaPrecio(p), precio: p.precio_centavos }))} />
        ) : (
          <section className="rounded-xl border border-linea bg-white p-5">
            <p className="text-sm text-veta">{tieneOpciones(d.datos) ? `Total de ${nombresOpciones(d.datos)[d.datos.opcionElegida ?? 0]}${d.datos.opcionElegida == null ? " (mientras el cliente elige)" : ""}` : "Total aprobado"}</p>
            <p className="text-3xl font-semibold tabular-nums">{formatoPesos(d.total_centavos ?? 0)}</p>
            <p className="mt-2 text-sm text-veta">{d.datos.materiales.length} materiales · plazo {d.datos.plazo}</p>
            {d.datos.variosMuebles && (d.total_centavos ?? 0) >= 6000000 && !tieneOpciones(d.datos) && (
              <p className="mt-1 text-sm text-amber-900">Es proyecto (varios muebles): al cliente se le manda la propuesta con la inversión total. Se hace desde la ficha del proyecto.</p>
            )}
            {tieneOpciones(d.datos) && (
              <div className="mt-3 rounded-md bg-papel p-3">
                <p className="mb-2 text-sm font-medium">{d.datos.opcionElegida == null ? "¿Cuál opción eligió el cliente?" : "Opción elegida"}</p>
                <div className="flex flex-wrap gap-2">
                  {resultadosPorOpcion(d.datos).map((o, i) => (
                    <form key={i} action={elegirOpcionAccion.bind(null, d.id, i)}>
                      <button className={`rounded-full border px-3 py-1.5 text-sm ${d.datos.opcionElegida === i ? "border-tinta bg-tinta text-white" : "border-linea bg-white hover:border-tinta"}`}>
                        {nombresOpciones(d.datos)[i]} · {formatoPesos(o.total)}
                      </button>
                    </form>
                  ))}
                </div>
                <p className="mt-2 text-xs text-veta">El contrato se hace con la opción elegida.</p>
              </div>
            )}
            {d.estado === "enviado" && <p className="mt-1 text-sm text-emerald-800">Enviada al cliente. El tablero avisa los seguimientos del día 1, 4, 11 y 30.</p>}
            {d.estado === "aprobado" && (
              <p className="mt-3 rounded-md bg-papel p-3 text-sm">Para mandarla: abre “Ver documento”, guárdala en PDF y envíala por WhatsApp. Luego marca “Ya se la mandé” para que empiecen los seguimientos.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/cotizaciones/${d.id}/documento`} className="rounded-md bg-pacific px-4 py-2.5 font-medium text-white hover:bg-pacific-oscuro">Ver documento</Link>
              {d.estado === "aprobado" && (
                <form action={cotizacionEnviada.bind(null, d.id)}>
                  <button className="rounded-md border border-emerald-700 px-4 py-2.5 font-medium text-emerald-800 hover:bg-emerald-700 hover:text-white">Ya se la mandé al cliente</button>
                </form>
              )}
              <form action={abrirCotizacion.bind(null, p.id)}>
                <button className="rounded-md border border-tinta px-4 py-2.5 font-medium hover:bg-tinta hover:text-white">Hacer cambios (versión nueva)</button>
              </form>
            </div>
          </section>
        )}

        {editable && (
          <section className="mt-6 rounded-xl border border-linea bg-white p-4">
            <h2 className="mb-2 font-medium">Siguiente paso</h2>
            {pendientes.length > 0 ? (
              <>
                <p className="text-sm text-veta">Antes de {esOmar ? "aprobar" : "mandarla a Omar"} falta (guarda primero tus cambios):</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{pendientes.map((f) => <li key={f}>{f}</li>)}</ul>
              </>
            ) : (
              <div className="flex flex-wrap items-start gap-3">
                {d.estado === "borrador" && !esOmar && (
                  <form action={mandarARevision.bind(null, d.id)}>
                    <button className="rounded-md bg-pacific px-4 py-2.5 font-medium text-white hover:bg-pacific-oscuro">Mandar a Omar para aprobar</button>
                  </form>
                )}
                {d.estado === "en_revision" && !esOmar && <p className="text-sm text-veta">Ya está con Omar. Si cambias algo, regresa a borrador.</p>}
                {esOmar && (
                  <form action={aprobarCotizacion.bind(null, d.id)}>
                    <button className="rounded-md bg-pacific px-4 py-2.5 font-medium text-white hover:bg-pacific-oscuro">Aprobar cotización</button>
                  </form>
                )}
                {esOmar && d.estado === "en_revision" && (
                  <form action={regresarCotizacion.bind(null, d.id)} className="flex flex-1 gap-2">
                    <input name="comentario" placeholder="¿Qué hay que cambiar?" className="min-w-0 flex-1 rounded-md border border-linea px-3 py-2.5" />
                    <button className="rounded-md border border-linea px-4 py-2.5 hover:border-tinta">Regresar a Leska</button>
                  </form>
                )}
              </div>
            )}
            <p className="mt-3 text-xs text-veta">Toda cotización formal sale solo con aprobación de Omar.</p>
          </section>
        )}
      </main>
    </>
  );
}
