import Link from "next/link";
import type { Pendiente, TipoPendiente } from "@/lib/tablero";
import { hecho } from "@/app/prospectos/acciones";

const ICONO: Record<TipoPendiente, string> = {
  sin_respuesta: "💬", por_aprobar: "✍️", anticipo: "💰", seguimiento: "📨", paso: "➡️", entrega: "🚚", liquidacion: "💵", evidencia: "📷",
};
const CON_HECHO: TipoPendiente[] = ["sin_respuesta", "seguimiento", "anticipo"];
const TEXTO_HECHO: Partial<Record<TipoPendiente, string>> = {
  sin_respuesta: "Ya lo contacté", seguimiento: "Ya lo mandé", anticipo: "Ya se lo recordé",
};

export function Tablero({ lista, ver, nombre }: { lista: Pendiente[]; ver: "mios" | "todos"; nombre: string }) {
  const visibles = ver === "mios" ? lista.filter((p) => !p.responsable || p.responsable === nombre) : lista;
  return (
    <section className="mb-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Para hoy <span className="text-base font-normal text-veta">({visibles.length})</span></h2>
        <div className="flex gap-1 rounded-full border border-linea bg-white p-0.5 text-sm">
          {(["mios", "todos"] as const).map((v) => (
            <Link key={v} href={v === "todos" ? "/?ver=todos" : "/"} className={`rounded-full px-3 py-1 ${ver === v ? "bg-tinta text-white" : ""}`}>
              {v === "mios" ? "Míos" : "Todos"}
            </Link>
          ))}
        </div>
      </div>
      {visibles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-linea p-6 text-center text-veta">Nada pendiente. 🙌</p>
      ) : (
        <ul className="space-y-2">
          {visibles.map((p, i) => (
            <li key={`${p.tipo}-${p.proyectoId}-${p.documentoId ?? i}`}
              className={`rounded-xl border bg-white p-3 ${p.urgente ? "border-pacific/40 shadow-[inset_3px_0_0_var(--color-pacific)]" : "border-linea"}`}>
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="text-xl leading-none">{ICONO[p.tipo]}</span>
                <Link href={p.enlace} className="min-w-0 flex-1">
                  <span className="block font-medium">{p.titulo} · <span className="tabular-nums text-pacific">{p.numero}</span> {p.cliente}</span>
                  <span className="block text-sm text-veta">{p.detalle}{p.responsable ? ` · ${p.responsable}` : ""}</span>
                </Link>
              </div>
              {(p.whatsapp?.enlace || CON_HECHO.includes(p.tipo)) && (
                <div className="mt-2 flex flex-wrap gap-2 pl-8">
                  {p.whatsapp?.enlace && (
                    <a href={p.whatsapp.enlace} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-600 px-3 py-1.5 text-sm text-white hover:bg-emerald-700">Abrir WhatsApp con el mensaje</a>
                  )}
                  {CON_HECHO.includes(p.tipo) && (
                    <form action={hecho.bind(null, p.tipo, p.proyectoId, p.documentoId ?? null, p.dia ?? null)}>
                      <button className="rounded-full border border-linea px-3 py-1.5 text-sm hover:border-tinta">{TEXTO_HECHO[p.tipo]}</button>
                    </form>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
