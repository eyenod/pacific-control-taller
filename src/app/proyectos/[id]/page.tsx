import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { ETAPAS } from "@/lib/etapas";
import { formatoPesos, porcentajeDe } from "@/lib/dinero";
import { fechaLarga } from "@/lib/fechas";
import { cotizacionesDe, folioDeCotizacion } from "@/lib/cotizacion/documentos";
import { abrirCotizacion } from "@/app/cotizaciones/acciones";
import { abrirContrato } from "@/app/contratos/acciones";
import { abrirPropuesta } from "@/app/propuestas/acciones";
import { propuestaDe } from "@/lib/propuesta";
import { abrirFicha } from "@/app/fichas/acciones";
import { fichaDe } from "@/lib/fichas";
import { contratosDe, folioDeContrato } from "@/lib/contratos/documentos";
import { CONCEPTOS, estadoDeCuenta } from "@/lib/pagos/pagos";
import { estadoCierre, evidenciasDe } from "@/lib/evidencia";
import { SeccionEntrega } from "@/componentes/SeccionEntrega";
import { SeccionSeguimiento, type DatosSeguimiento } from "@/componentes/SeccionSeguimiento";
import { fotosEspacio } from "@/lib/prospectos";
import { cambiosDe } from "@/lib/edicion";
import { esExterno } from "@/lib/externos";
import { avisoRevisado } from "@/app/proyectos/acciones-edicion";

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

const ESTADO_COT: Record<string, string> = {
  borrador: "Borrador", en_revision: "Esperando a Omar", aprobado: "Aprobada", enviado: "Enviada", anulado: "Anulada",
};

/** "2026-12-11 03:05:00" (UTC, de SQLite) → "10 dic 2026, 21:05" en hora del taller (UTC−6, sin horario de verano). */
function momento(utc: string): string {
  const d = new Date(new Date(`${utc.replace(" ", "T")}Z`).getTime() - 6 * 3600_000);
  const mes = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][d.getUTCMonth()];
  return `${d.getUTCDate()} ${mes} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

const fecha = (f: string | null) => (f ? fechaLarga(f) : <span className="text-veta">Sin fecha</span>);

export default async function FichaProyecto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; aviso?: string }> }) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { error, aviso } = await searchParams;
  const db = base();
  const p = db.prepare(`
      SELECT p.*, c.nombre AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?`)
    .get(Number(id)) as Proyecto | undefined;
  if (!p) notFound();

  const cotizaciones = cotizacionesDe(db, p.id);
  const contratos = contratosDe(db, p.id);
  const cuenta = estadoDeCuenta(db, p.id);
  const seguimiento = p.importado === 0 && ["prospecto", "cotizado", "apartado", "contratado"].includes(p.etapa)
    ? (() => {
        const f = db.prepare(`SELECT p.id, c.nombre AS cliente, c.telefono, p.descripcion, p.origen, p.contactado_en, p.siguiente_paso,
                                     p.siguiente_fecha, p.responsable_id, coalesce(c.no_contactar, 0) AS no_contactar
                              FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?`).get(p.id) as unknown as DatosSeguimiento;
        const aprueba = p.cliente_id
          ? (db.prepare("SELECT nombre, telefono FROM contactos WHERE cliente_id = ? AND papel IN ('aprueba', 'ambos') ORDER BY id DESC LIMIT 1").get(p.cliente_id) as { nombre: string; telefono: string | null } | undefined)
          : undefined;
        return { ...f, cliente: f.cliente ?? "", aprueba: aprueba ?? null };
      })()
    : null;
  const usuarios = db.prepare("SELECT id, nombre FROM usuarios WHERE activo = 1 ORDER BY id").all() as Array<{ id: number; nombre: string }>;
  const partidas = db.prepare("SELECT indice FROM partidas WHERE proyecto_id = ? ORDER BY indice").all(p.id) as Array<{ indice: number }>;
  const avisos = db.prepare(`SELECT id, fila, tipo, detalle FROM avisos_importacion WHERE numero = ? AND hoja = ? ORDER BY fila`)
    .all(p.numero, p.hoja_origen) as Array<{ id: number; fila: number | null; tipo: string; detalle: string }>;
  const historial = cambiosDe(db, p.id);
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
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-sm ${ETAPAS[p.etapa]?.clase ?? ""}`}>{ETAPAS[p.etapa]?.nombre ?? p.etapa}</span>
            <Link href={`/proyectos/${p.id}/editar`} className="rounded-md border border-tinta px-3 py-1.5 text-sm hover:bg-tinta hover:text-white">Editar</Link>
          </div>
        </div>

        {aviso && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{aviso}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}
        {avisos.length > 0 && (
          <section className="mt-6 rounded-xl border border-pacific/30 bg-red-50/60 p-4">
            <h2 className="mb-1 font-medium text-pacific-oscuro">Para revisar ({avisos.length})</h2>
            <p className="mb-2 text-xs text-veta">Se quitan solos al corregir el dato con «Editar». Si ya está bien, márcalo como revisado.</p>
            <ul className="space-y-2 text-sm">
              {avisos.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3">
                  <span>{a.fila ? `Renglón ${a.fila} del Excel: ` : ""}{a.detalle}</span>
                  <form action={avisoRevisado.bind(null, p.id, a.id)}>
                    <button className="shrink-0 rounded-md border border-linea bg-white px-2 py-1 text-xs hover:border-tinta">Ya lo revisé</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}

        {seguimiento && <SeccionSeguimiento d={seguimiento} fotos={fotosEspacio(db, p.id)} usuarios={usuarios} />}

        <dl className="mt-6 rounded-xl border border-linea bg-white px-4">
          <Dato etiqueta="Total">{p.total_centavos != null ? <span className="text-lg font-semibold tabular-nums">{formatoPesos(p.total_centavos)}</span> : <span className="text-veta">Sin total</span>}</Dato>
          <Dato etiqueta="Partidas">{partidas.map((x) => (x.indice === 1 ? `${p.numero}` : `${p.numero}-${x.indice}`)).join(", ")}</Dato>
          <Dato etiqueta="Solicitud">{fecha(p.fecha_cotizacion)}</Dato>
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

        <section className="mt-6 rounded-xl border border-linea bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-medium">Cotizaciones</h2>
            <div className="flex flex-wrap justify-end gap-2">
            {p.importado === 1 && cotizaciones.length === 0 && (
              <Link href={`/proyectos/${p.id}/externo?tipo=cotizacion`} className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">Ya existe: subirla</Link>
            )}
            {!cotizaciones.some((c) => c.estado === "borrador" || c.estado === "en_revision") && (
              <form action={abrirCotizacion.bind(null, p.id)}>
                <button disabled={p.importado === 0 && fotosEspacio(db, p.id).length < 2} title="Primero sube dos fotos del espacio"
                  className="rounded-md bg-pacific px-3 py-2 text-sm font-medium text-white hover:bg-pacific-oscuro disabled:opacity-40">
                  {cotizaciones.length ? "Nueva versión" : "Hacer cotización"}
                </button>
              </form>
            )}
            </div>
          </div>
          {cotizaciones.length === 0 ? (
            <p className="text-sm text-veta">Todavía no hay cotización.</p>
          ) : (
            <ul className="divide-y divide-linea">
              {cotizaciones.map((c) => (
                <li key={c.id}>
                  <Link href={`/cotizaciones/${c.id}`} target={esExterno(c.datos) ? "_blank" : undefined} className="flex items-center gap-3 py-2.5 hover:text-pacific">
                    <span className="font-medium tabular-nums">{folioDeCotizacion(p.numero, c)}</span>
                    <span className="text-sm text-veta">{esExterno(c.datos) ? `Hecha fuera de la app · ${c.datos.externo.nombreOriginal}` : ESTADO_COT[c.estado]}</span>
                    <span className="ml-auto tabular-nums">{formatoPesos(c.total_centavos ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {p.importado === 0 && (
          <section className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-linea bg-white p-4">
            <div>
              <h2 className="font-medium">Propuesta y ficha técnica</h2>
              <p className="text-sm text-veta">{propuestaDe(db, p.id) ? "Lámina por mueble e inversión del proyecto." : "Concept board con la inversión calculada."}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <form action={abrirPropuesta.bind(null, p.id)}>
                <button className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">{propuestaDe(db, p.id) ? "Propuesta" : "Hacer propuesta"}</button>
              </form>
              <form action={abrirFicha.bind(null, p.id)}>
                <button className="rounded-md border border-linea px-3 py-2 text-sm hover:border-tinta">{fichaDe(db, p.id) ? "Ficha técnica" : "Hacer ficha"}</button>
              </form>
            </div>
          </section>
        )}

        <section className="mt-3 rounded-xl border border-linea bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-medium">Contrato</h2>
            <div className="flex flex-wrap justify-end gap-2">
            {p.importado === 1 && contratos.length === 0 && (
              <Link href={`/proyectos/${p.id}/externo?tipo=contrato`} className="rounded-md border border-tinta px-3 py-2 text-sm hover:bg-tinta hover:text-white">Ya firmado: subirlo</Link>
            )}
            {cotizaciones.some((c) => c.estado === "aprobado" && c.es_final) && !contratos.some((c) => c.estado === "borrador" || c.estado === "en_revision") && (
              <form action={abrirContrato.bind(null, p.id)}>
                <button className="rounded-md bg-pacific px-3 py-2 text-sm font-medium text-white hover:bg-pacific-oscuro">
                  {contratos.length ? "Nueva versión" : "Hacer contrato"}
                </button>
              </form>
            )}
            </div>
          </div>
          {contratos.length === 0 ? (
            <p className="text-sm text-veta">{cotizaciones.some((c) => c.estado === "aprobado") ? "Todavía no hay contrato." : "Se hace cuando Omar aprueba la cotización."}
              {p.importado === 1 && " Si ya se firmó en papel, súbelo con «Ya firmado»."}</p>
          ) : (
            <ul className="divide-y divide-linea">
              {contratos.map((c) => (
                <li key={c.id}>
                  <Link href={`/contratos/${c.id}`} target={esExterno(c.datos) ? "_blank" : undefined} className="flex items-center gap-3 py-2.5 hover:text-pacific">
                    <span className="font-medium tabular-nums">{folioDeContrato(p.numero, c)}</span>
                    <span className="text-sm text-veta">{esExterno(c.datos) ? `Firmado fuera de la app · ${c.datos.externo.nombreOriginal}` : ESTADO_COT[c.estado]}</span>
                    <span className="ml-auto tabular-nums">{formatoPesos(c.total_centavos ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-3 rounded-xl border border-linea bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-medium">Pagos</h2>
            {cuenta && cuenta.saldo > 0 && (
              <Link href={`/proyectos/${p.id}/pago`} className="rounded-md bg-pacific px-3 py-2 text-sm font-medium text-white hover:bg-pacific-oscuro">Registrar pago</Link>
            )}
          </div>
          {!cuenta ? (
            <p className="text-sm text-veta">{p.importado === 1 ? "Se registran cuando hay contrato: aprobado en la app o subido con «Ya firmado»." : "Se registran cuando Omar aprueba el contrato."}</p>
          ) : (
            <>
              <div className="mb-3 grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-lg bg-papel p-2"><p className="text-veta">Total</p><p className="font-semibold tabular-nums">{formatoPesos(cuenta.total)}</p></div>
                <div className="rounded-lg bg-papel p-2"><p className="text-veta">Pagado</p><p className="font-semibold tabular-nums">{formatoPesos(cuenta.pagado)}</p></div>
                <div className={`rounded-lg p-2 ${cuenta.saldo === 0 ? "bg-emerald-50" : "bg-amber-50"}`}><p className="text-veta">Saldo</p><p className="font-semibold tabular-nums">{cuenta.saldo === 0 ? "Liquidado" : formatoPesos(cuenta.saldo)}</p></div>
              </div>
              {cuenta.registrados.length === 0 ? (
                <p className="text-sm text-veta">Sin pagos todavía. Esquema: {cuenta.programados.map((x) => `${x.pct}%`).join(" / ")}{cuenta.apartado ? " (con apartado)" : ""}.</p>
              ) : (
                <ul className="divide-y divide-linea text-sm">
                  {cuenta.registrados.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 py-2">
                      <a href={`/archivos/${r.comprobante}`} target="_blank" rel="noreferrer" className="shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/archivos/${r.comprobante}`} alt="Comprobante" className="h-10 w-10 rounded border border-linea object-cover" />
                      </a>
                      <span className="flex-1">{CONCEPTOS[r.concepto]}<span className="block text-xs text-veta">{fechaLarga(r.fecha)}</span></span>
                      <span className="tabular-nums">{formatoPesos(r.monto_centavos)}</span>
                      {r.recibo_documento_id && <Link href={`/recibos/${r.recibo_documento_id}`} className="text-pacific underline">Recibo</Link>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {(p.importado === 0 || cuenta) && (
          <SeccionEntrega proyectoId={p.id} estado={estadoCierre(db, p.id)} evidencias={evidenciasDe(db, p.id)} esOmar={usuario.rol === "dueno"} />
        )}

        {historial.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-2 font-medium">Cambios</h2>
            <ul className="divide-y divide-linea rounded-xl border border-linea bg-white text-sm">
              {historial.map((h, i) => (
                <li key={i} className="px-4 py-2.5">
                  <span className="block text-xs text-veta">{momento(h.creado_en)} · {h.quien ?? "—"}{h.evento === "aviso_revisado" ? " · marcó como revisado" : ""}</span>
                  {h.detalle}
                </li>
              ))}
            </ul>
          </section>
        )}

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
