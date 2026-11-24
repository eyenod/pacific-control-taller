import Link from "next/link";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { reporteDelMes } from "@/lib/reporte";
import { CANALES, type Canal } from "@/lib/prospectos";
import { formatoPesos } from "@/lib/dinero";
import { MESES, hoyEnTaller } from "@/lib/fechas";
import { BotonImprimir } from "@/componentes/BotonImprimir";

export const dynamic = "force-dynamic";

export default async function Reporte({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const usuario = await requerirUsuario();
  const { mes: m } = await searchParams;
  const mes = m && /^\d{4}-\d{2}$/.test(m) ? m : hoyEnTaller().slice(0, 7);
  const [a, n] = mes.split("-").map(Number);
  const anterior = n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, "0")}`;
  const siguiente = n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, "0")}`;
  const r = reporteDelMes(base(), mes);
  const tarjeta = (t: string, v: string, sub?: string) => (
    <div className="rounded-xl border border-linea bg-white p-4">
      <p className="text-sm text-veta">{t}</p>
      <p className="text-2xl font-semibold tabular-nums">{v}</p>
      {sub && <p className="text-sm text-veta">{sub}</p>}
    </div>
  );
  return (
    <>
      <div className="print:hidden"><Encabezado usuario={usuario} /></div>
      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Reporte de {MESES[n - 1]} {a}</h1>
          <span className="ml-auto flex items-center gap-2 text-sm print:hidden">
            <Link href={`/reporte?mes=${anterior}`} className="rounded-md border border-linea px-3 py-1.5">←</Link>
            <Link href={`/reporte?mes=${siguiente}`} className="rounded-md border border-linea px-3 py-1.5">→</Link>
          </span>
          <div className="print:hidden"><BotonImprimir /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {tarjeta("Clientes nuevos", String(r.prospectos), Object.entries(r.porCanal).map(([k, v]) => `${CANALES[k as Canal] ?? k} ${v}`).join(" · ") || undefined)}
          {tarjeta("Tiempo de respuesta", r.respuestaMinutos === null ? "—" : r.respuestaMinutos < 120 ? `${r.respuestaMinutos} min` : `${Math.round(r.respuestaMinutos / 60)} h`, "mediana")}
          {tarjeta("Cotizaciones aprobadas", String(r.cotizacionesAprobadas), formatoPesos(r.montoCotizado))}
          {tarjeta("Contratos", String(r.contratos), formatoPesos(r.montoContratado))}
          {tarjeta("Cobrado", formatoPesos(r.cobrado), `${r.pagos} pago(s)`)}
          {tarjeta("Entregados / cerrados", `${r.entregados} / ${r.cerrados}`, r.comisiones ? `Comisiones ${formatoPesos(r.comisiones)}` : undefined)}
        </div>
        {r.cancelados > 0 && <p className="mt-4 text-sm text-veta">Cancelados en el mes: {r.cancelados}.</p>}
        <p className="mt-6 text-xs text-veta">Cuenta solo lo capturado en el sistema (el histórico del Excel no tiene estos datos).</p>
      </main>
    </>
  );
}
