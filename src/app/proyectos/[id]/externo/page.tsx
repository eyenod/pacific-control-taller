import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { BotonEnviar } from "@/componentes/BotonEnviar";
import { formatoPesos } from "@/lib/dinero";
import { hoyEnTaller } from "@/lib/fechas";
import { FORMAS_PAGO } from "@/lib/contratos/redaccion";
import { partidasDisponibles } from "@/lib/contratos/documentos";
import { puedeRegistrar } from "@/lib/externos";
import { subirContratoExterno, subirCotizacionExterna } from "@/app/proyectos/acciones-externos";

export const dynamic = "force-dynamic";

const caja = "w-full rounded-md border border-linea bg-white px-3 py-2.5 text-base";
const ACEPTA = ".pdf,.xlsx,.xls,.docx,.doc,.jpg,.jpeg,.png,.webp,.heic";

export default async function DocumentoExterno({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; error?: string }>;
}) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { tipo, error } = await searchParams;
  const db = base();
  const p = db.prepare("SELECT p.id, p.numero, p.descripcion, p.total_centavos, p.importado, c.nombre AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?")
    .get(Number(id)) as { id: number; numero: number; descripcion: string; total_centavos: number | null; importado: number; cliente: string | null } | undefined;
  if (!p || p.importado !== 1) notFound();
  const puede = puedeRegistrar(db, p.id);
  const esContrato = tipo === "contrato";
  const partidas = partidasDisponibles(db, p.id);
  const totalCot = partidas.reduce((s, x) => s + x.total, 0);

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-xl px-4 pb-16 pt-6">
        <Link href={`/proyectos/${p.id}`} className="text-sm text-veta hover:text-tinta">← Proyecto {p.numero}</Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold tracking-tight">
          {esContrato ? "Contrato ya firmado" : "Cotización ya hecha"}
        </h1>
        <p className="mb-5 text-veta">
          {p.cliente ?? "Sin cliente"} · Sube el archivo tal como se mandó al cliente. No se vuelve a generar ni a firmar: queda guardado
          como respaldo, con tu nombre, y sube así al Drive.
        </p>
        {error && <p role="alert" className="mb-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}

        {!esContrato && !puede.cotizacion && <p className="rounded-lg bg-amber-50 p-3 text-sm">Este proyecto ya tiene cotización en la app.</p>}
        {esContrato && !puede.contrato && <p className="rounded-lg bg-amber-50 p-3 text-sm">Este proyecto ya tiene contrato en la app.</p>}

        {!esContrato && puede.cotizacion && (
          <form action={subirCotizacionExterna.bind(null, p.id)} className="space-y-4 rounded-xl border border-linea bg-white p-5">
            <label className="block text-sm"><span className="mb-1 block text-veta">Archivo de la cotización (PDF, Excel, Word o foto)</span>
              <input type="file" name="archivo" accept={ACEPTA} required className="block w-full text-sm" /></label>
            <label className="block text-sm"><span className="mb-1 block text-veta">Total de la cotización (pesos, con IVA)</span>
              <input name="total" inputMode="decimal" required defaultValue={p.total_centavos ? (p.total_centavos / 100).toFixed(2) : ""} placeholder="45,000" className={caja} /></label>
            <label className="block text-sm"><span className="mb-1 block text-veta">Qué incluye (opcional)</span>
              <textarea name="descripcion" rows={2} defaultValue={p.descripcion} className={caja} /></label>
            <BotonEnviar texto="Guardar cotización" pendiente="Subiendo…" />
          </form>
        )}

        {esContrato && puede.contrato && (
          <form action={subirContratoExterno.bind(null, p.id)} className="space-y-4 rounded-xl border border-linea bg-white p-5">
            <label className="block text-sm"><span className="mb-1 block text-veta">Contrato firmado (PDF o foto)</span>
              <input type="file" name="archivo" accept={ACEPTA} required className="block w-full text-sm" /></label>
            {partidas.length > 0 ? (
              <p className="rounded-lg bg-papel p-3 text-sm">Total: <strong className="tabular-nums">{formatoPesos(totalCot)}</strong>, sale de la cotización {partidas.map((x) => x.folioCotizacion).join(", ")}.</p>
            ) : (
              <label className="block text-sm"><span className="mb-1 block text-veta">Total del contrato (pesos, con IVA)</span>
                <input name="total" inputMode="decimal" required defaultValue={p.total_centavos ? (p.total_centavos / 100).toFixed(2) : ""} placeholder="45,000" className={caja} /></label>
            )}
            <fieldset className="text-sm">
              <legend className="mb-1 text-veta">Cómo se paga</legend>
              <div className="flex gap-4">
                <label className="flex items-center gap-2"><input type="radio" name="esquema" value="60/40" defaultChecked /> 60 / 40</label>
                <label className="flex items-center gap-2"><input type="radio" name="esquema" value="50/30/20" /> 50 / 30 / 20</label>
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="apartado" value="si" /> Se apartó la fecha con 20 %</label>
            <label className="block text-sm"><span className="mb-1 block text-veta">Forma de pago</span>
              <select name="forma" defaultValue="transferencia" className={caja}>
                {Object.entries(FORMAS_PAGO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1 block text-veta">Fecha de firma</span>
                <input type="date" name="fecha_firma" required max={hoyEnTaller()} className={caja} /></label>
              <label className="block text-sm"><span className="mb-1 block text-veta">Entrega en el contrato</span>
                <input type="date" name="entrega" className={caja} />
                <span className="mt-1 block text-xs text-veta">Si no la trae, se ponen 6 semanas desde la firma.</span></label>
            </div>
            <BotonEnviar texto="Guardar contrato" pendiente="Subiendo…" />
            <p className="text-xs text-veta">Después registra cada pago que ya se hizo con «Registrar pago» y su comprobante; el recibo sale solo.</p>
          </form>
        )}
      </main>
    </>
  );
}
