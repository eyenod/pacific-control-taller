import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { ETAPAS } from "@/lib/etapas";
import { formatoPesos, porcentajeDe } from "@/lib/dinero";
import { fechaLarga } from "@/lib/fechas";

export const dynamic = "force-dynamic";

interface Proyecto {
  id: number; numero: number; folio_original: string | null; cliente: string | null; cliente_id: number | null;
  descripcion: string; etapa: string; fecha_cotizacion: string | null; fecha_anticipo: string | null;
  entrega_estimada: string | null; entrega_real: string | null; total_centavos: number | null;
  comision_centavos: number | null; hoja_origen: string | null; notas_originales: string | null; importado: number;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-linea py-3 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="text-sm text-veta">{etiqueta}</dt>
      <dd className="mt-0.5 sm:mt-0">{children}</dd>
    </div>
  );
}

const fecha = (f: string | null) => (f ? fechaLarga(f) : <span className="text-veta">Sin fecha</span>);

export default async function FichaProyecto({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const db = base();
  const p = db.prepare(`
      SELECT p.*, c.nombre AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?`)
    .get(Number(id)) as Proyecto | undefined;
  if (!p) notFound();

  const partidas = db.prepare("SELECT indice FROM partidas WHERE proyecto_id = ? ORDER BY indice").all(p.id) as Array<{ indice: number }>;
  const avisos = db.prepare(`SELECT fila, tipo, detalle FROM avisos_importacion WHERE numero = ? AND hoja = ? ORDER BY fila`)
    .all(p.numero, p.hoja_origen) as Array<{ fila: number | null; tipo: string; detalle: string }>;
  const otros = p.cliente_id
    ? (db.prepare("SELECT id, numero, folio_original, descripcion FROM proyectos WHERE cliente_id = ? AND id <> ? ORDER BY numero DESC")
        .all(p.cliente_id, p.id) as Array<{ id: number; numero: number; folio_original: string | null; descripcion: string }>)
    : [];

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">
        <Link href="/" className="text-sm text-veta hover:text-tinta">← Proyectos</Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="tabular-nums text-sm font-semibold text-pacific">Proyecto {p.folio_original ?? p.numero}</p>
            <h1 className="text-2xl font-semibold tracking-tight">{p.cliente ?? "Sin cliente"}</h1>
            <p className="text-veta">{p.descripcion || "Sin descripción"}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm ${ETAPAS[p.etapa]?.clase ?? ""}`}>{ETAPAS[p.etapa]?.nombre ?? p.etapa}</span>
        </div>

        {avisos.length > 0 && (
          <section className="mt-6 rounded-xl border border-pacific/30 bg-red-50/60 p-4">
            <h2 className="mb-2 font-medium text-pacific-oscuro">Para revisar ({avisos.length})</h2>
            <ul className="space-y-1 text-sm">
              {avisos.map((a, i) => <li key={i}>{a.fila ? `Renglón ${a.fila}: ` : ""}{a.detalle}</li>)}
            </ul>
          </section>
        )}

        <dl className="mt-6 rounded-xl border border-linea bg-white px-4">
          <Dato etiqueta="Total">{p.total_centavos != null ? <span className="text-lg font-semibold tabular-nums">{formatoPesos(p.total_centavos)}</span> : <span className="text-veta">Sin total</span>}</Dato>
          <Dato etiqueta="Partidas">{partidas.map((x) => (x.indice === 1 ? `${p.numero}` : `${p.numero}-${x.indice}`)).join(", ")}</Dato>
          <Dato etiqueta="Cotización">{fecha(p.fecha_cotizacion)}</Dato>
          <Dato etiqueta="Anticipo">{fecha(p.fecha_anticipo)}</Dato>
          <Dato etiqueta="Entrega estimada">{fecha(p.entrega_estimada)}</Dato>
          <Dato etiqueta="Entrega final">{fecha(p.entrega_real)}</Dato>
          <Dato etiqueta="Comisión">
            {p.comision_centavos != null ? (
              <>
                {formatoPesos(p.comision_centavos)}
                {p.total_centavos ? <span className="text-sm text-veta"> · {porcentajeDe(p.comision_centavos, p.total_centavos)} %</span> : null}
              </>
            ) : <span className="text-veta">—</span>}
          </Dato>
          {p.notas_originales && <Dato etiqueta="Notas del Excel">{p.notas_originales}</Dato>}
          {p.importado === 1 && <Dato etiqueta="Origen">Importado de la hoja {p.hoja_origen}</Dato>}
        </dl>

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          {["Cotización", "Contrato", "Pagos y evidencia"].map((t) => (
            <div key={t} className="rounded-xl border border-dashed border-linea p-4 text-sm text-veta">
              <p className="font-medium text-tinta">{t}</p>
              <p>Llega en las siguientes entregas.</p>
            </div>
          ))}
        </section>

        {otros.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 font-medium">Otros proyectos del mismo cliente</h2>
            <ul className="divide-y divide-linea rounded-xl border border-linea bg-white">
              {otros.map((o) => (
                <li key={o.id}>
                  <Link href={`/proyectos/${o.id}`} className="flex gap-3 px-4 py-3 hover:bg-papel">
                    <span className="tabular-nums text-sm text-pacific">{o.folio_original ?? o.numero}</span>
                    <span className="truncate">{o.descripcion}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
