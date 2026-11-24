import Link from "next/link";
import { notFound } from "next/navigation";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { CONCEPTOS, estadoDeCuenta, siguientePago } from "@/lib/pagos/pagos";
import { FORMAS_PAGO, type FormaPago } from "@/lib/contratos/redaccion";
import { formatoPesos } from "@/lib/dinero";
import { hoyEnTaller } from "@/lib/fechas";
import { confirmarPago, subirComprobante } from "@/app/pagos/acciones";
import { BotonEnviar } from "@/componentes/BotonEnviar";

export const dynamic = "force-dynamic";
const caja = "w-full rounded-md border border-linea bg-white px-3 py-3 text-base";

export default async function RegistrarPago({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ foto?: string; leido?: string; error?: string }>;
}) {
  const usuario = await requerirUsuario();
  const { id } = await params;
  const { foto, leido, error } = await searchParams;
  const db = base();
  const p = db.prepare("SELECT p.id, p.numero, c.nombre AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?")
    .get(Number(id)) as { id: number; numero: number; cliente: string | null } | undefined;
  if (!p) notFound();
  const e = estadoDeCuenta(db, p.id);
  const sig = e ? siguientePago(e) : null;
  const montoLeido = leido ? Number(leido) : null;
  const propuesto = montoLeido ?? sig?.monto ?? 0;

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-md px-4 pb-16 pt-6">
        <Link href={`/proyectos/${p.id}`} className="text-sm text-veta hover:text-tinta">← {p.cliente ?? "Proyecto"} · {p.numero}</Link>
        <h1 className="mt-3 mb-1 text-2xl font-semibold tracking-tight">Registrar pago</h1>
        {e && sig && (
          <p className="mb-5 text-veta">Toca: <span className="font-medium text-tinta">{CONCEPTOS[sig.concepto]}</span> · {formatoPesos(sig.monto)} · saldo {formatoPesos(e.saldo)}</p>
        )}
        {error && <p role="alert" className="mb-4 rounded-lg border border-pacific/30 bg-red-50 p-3 text-sm text-pacific-oscuro">{error}</p>}

        {!e ? (
          <p className="rounded-xl border border-linea bg-white p-4 text-sm">Los pagos se registran cuando el contrato está aprobado.</p>
        ) : e.saldo <= 0 ? (
          <p className="rounded-xl border border-linea bg-white p-4 text-sm">Este proyecto ya está liquidado.</p>
        ) : !foto ? (
          <form action={subirComprobante.bind(null, p.id)} className="space-y-4 rounded-xl border border-linea bg-white p-5">
            <p className="font-medium">1. Foto del comprobante</p>
            <p className="text-sm text-veta">Transferencia, Mercado Pago o voucher de terminal. En efectivo, la foto del recibo firmado por el cliente. Sin foto no se registra el pago.</p>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-linea p-8 text-center hover:border-tinta">
              <span className="text-3xl" aria-hidden="true">📷</span>
              <span className="font-medium">Tomar foto o elegir imagen</span>
              <input type="file" name="foto" accept="image/*" capture="environment" required className="max-w-full text-sm" />
            </label>
            <BotonEnviar texto="Subir y leer el monto" pendiente="Leyendo la foto…" />
          </form>
        ) : (
          <form action={confirmarPago.bind(null, p.id, foto)} className="space-y-4 rounded-xl border border-linea bg-white p-5">
            <p className="font-medium">2. Confirma los datos</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/archivos/${foto}`} alt="Comprobante" className="max-h-72 w-full rounded-lg border border-linea object-contain" />
            <p className={`rounded-md p-2 text-sm ${montoLeido === null ? "bg-amber-50 text-amber-900" : montoLeido === sig?.monto ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
              {montoLeido === null
                ? "No pude leer el monto en la foto. Escríbelo tal como aparece."
                : montoLeido === sig?.monto
                  ? `La foto dice ${formatoPesos(montoLeido)}, justo lo que tocaba.`
                  : `La foto dice ${formatoPesos(montoLeido)}; lo que tocaba era ${formatoPesos(sig?.monto ?? 0)}. Revisa antes de confirmar.`}
            </p>
            <label className="block text-sm"><span className="mb-1 block text-veta">Monto recibido</span>
              <input name="monto" inputMode="decimal" required defaultValue={(propuesto / 100).toFixed(2)} className={`${caja} text-lg font-semibold tabular-nums`} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm"><span className="mb-1 block text-veta">Fecha del pago</span>
                <input type="date" name="fecha" required defaultValue={hoyEnTaller()} className={caja} /></label>
              <label className="block text-sm"><span className="mb-1 block text-veta">Forma de pago</span>
                <select name="forma" defaultValue={e.formaPago} className={caja}>
                  {(Object.keys(FORMAS_PAGO) as FormaPago[]).map((k) => <option key={k} value={k}>{FORMAS_PAGO[k]}</option>)}
                </select></label>
            </div>
            <BotonEnviar texto="Confirmar y generar recibo" pendiente="Generando recibo…" />
            <p className="text-center text-sm"><Link href={`/proyectos/${p.id}/pago`} className="text-veta underline">Usar otra foto</Link></p>
          </form>
        )}
      </main>
    </>
  );
}
