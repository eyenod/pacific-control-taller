import Link from "next/link";
import { esExterno } from "@/lib/externos";
import { notFound, redirect } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { EditorContrato } from "@/componentes/EditorContrato";
import {
  bloqueos, contrato, folioDeContrato, partidasDisponibles, proveedor, proyectoYCliente, redaccionesAprobadas, revisar,
} from "@/lib/contratos/documentos";
import { entregaComprometida } from "@/lib/contratos/redaccion";
import { formatoPesos } from "@/lib/dinero";
import { fechaLarga } from "@/lib/fechas";
import { abrirContrato, guardar, regresar } from "../acciones";

export const dynamic = "force-dynamic";

const ESTADOS = {
  borrador: { t: "Borrador", c: "bg-stone-100 text-stone-700" },
  en_revision: { t: "Esperando a Omar", c: "bg-amber-100 text-amber-900" },
  aprobado: { t: "Aprobado", c: "bg-emerald-100 text-emerald-900" },
  enviado: { t: "Enviado", c: "bg-sky-100 text-sky-900" },
  anulado: { t: "Anulado", c: "bg-red-50 text-red-800" },
} as const;

export default async function PaginaContrato({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; guardado?: string }>;
}) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error, guardado } = await searchParams;
  const db = base();
  const c = contrato(db, Number(id));
  if (!c) notFound();
  // Hecho fuera de la app: el documento es el archivo original.
  if (esExterno(c.datos)) redirect(`/archivos/${c.datos.externo.archivo}`);
  const p = proyectoYCliente(db, c.proyecto_id);
  const prov = proveedor(db);
  const aprobadas = redaccionesAprobadas(db);
  const rev = revisar(c.datos, { nombre: p.cliente ?? "", domicilio: p.domicilio ?? "" }, prov, aprobadas);
  const faltan = bloqueos(rev);
  const editable = c.estado === "borrador" || c.estado === "en_revision";
  const esOmar = usuario.rol === "dueno";
  const ultimo = db.prepare("SELECT evento, detalle FROM bitacora WHERE proyecto_id = ? AND evento LIKE 'contrato_%' ORDER BY id DESC LIMIT 1")
    .get(p.id) as { evento: string; detalle: string } | undefined;
  const estado = ESTADOS[c.estado];

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-2xl px-4 pb-8 pt-6">
        <Link href={`/proyectos/${p.id}`} className="text-sm text-veta hover:text-tinta">← {p.cliente ?? "Proyecto"}</Link>
        <div className="mt-3 mb-5 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Contrato <span className="text-pacific tabular-nums">{folioDeContrato(p.numero, c)}</span></h1>
          <span className={`rounded-full px-3 py-1 text-sm ${estado.c}`}>{estado.t}</span>
          <Link href={`/contratos/${c.id}/documento`} className="ml-auto text-sm underline">Vista previa</Link>
        </div>

        {error && <p role="alert" className="mb-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {guardado && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Guardado.</p>}
        {c.estado === "borrador" && ultimo?.evento === "contrato_regresado" && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Omar lo regresó: “{ultimo.detalle}”</p>
        )}
        {esOmar && faltan.some((f) => f.startsWith("Datos de Pacific") || f.startsWith("Omar aprobó")) && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Hay pendientes que se resuelven en <Link href="/configuracion" className="underline">Configuración</Link>.
          </p>
        )}

        {editable ? (
          <>
            <EditorContrato inicial={c.datos} disponibles={partidasDisponibles(db, p.id)} cliente={p.cliente ?? ""} domicilioInicial={p.domicilio ?? ""}
              proveedor={prov} aprobadas={aprobadas} esOmar={esOmar} guardar={guardar.bind(null, c.id)}
              accion={esOmar ? { etiqueta: "Guardar, aprobar y firmar", valor: "aprobar" } : c.estado === "borrador" ? { etiqueta: "Guardar y mandar a Omar", valor: "mandar" } : null} />
            {!esOmar && c.estado === "en_revision" && <p className="mt-3 text-center text-sm text-veta">Ya está con Omar. Si guardas un cambio, regresa a borrador.</p>}
            {esOmar && c.estado === "en_revision" && (
              <form action={regresar.bind(null, c.id)} className="mt-4 flex gap-2 rounded-xl border border-linea bg-white p-3">
                <input name="comentario" placeholder="¿Qué hay que cambiar?" className="min-w-0 flex-1 rounded-md border border-linea px-3 py-2.5" />
                <button className="rounded-md border border-linea px-4 py-2.5 hover:border-tinta">Regresar a Leska</button>
              </form>
            )}
          </>
        ) : (
          <section className="rounded-xl border border-linea bg-white p-5">
            <p className="text-sm text-veta">Total</p>
            <p className="text-3xl font-semibold tabular-nums">{formatoPesos(c.total_centavos ?? 0)}</p>
            <p className="mt-2 text-sm">Entrega: {fechaLarga(entregaComprometida(c.datos))}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/contratos/${c.id}/documento`} className="rounded-md bg-pacific px-4 py-2.5 font-medium text-white hover:bg-pacific-oscuro">Ver contrato firmado</Link>
              <form action={abrirContrato.bind(null, p.id)}><button className="rounded-md border border-tinta px-4 py-2.5 font-medium hover:bg-tinta hover:text-white">Hacer cambios (versión nueva)</button></form>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
