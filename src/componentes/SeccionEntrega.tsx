import type { Evidencia, EstadoCierre } from "@/lib/evidencia";
import { formatoPesos } from "@/lib/dinero";
import { hoyEnTaller } from "@/lib/fechas";
import { BotonEnviar } from "@/componentes/BotonEnviar";
import {
  cancelarProyecto, cerrar, entregado, pausarProyecto, reanudarProyecto, subirEvidencia, terminado,
} from "@/app/evidencia/acciones";

const PASOS = [
  ["en_produccion", "En producción"], ["terminado", "Terminado"], ["entregado", "Entregado"], ["cerrado", "Cerrado"],
] as const;

export function SeccionEntrega({ proyectoId, estado, evidencias, esOmar }: {
  proyectoId: number;
  estado: EstadoCierre;
  evidencias: Evidencia[];
  esOmar: boolean;
}) {
  const indice = PASOS.findIndex(([k]) => k === estado.etapa);
  const activo = indice >= 0;
  const tipoSugerido = estado.etapa === "en_produccion" ? "terminado" : "instalado";
  return (
    <section id="entrega" className="mt-3 rounded-xl border border-linea bg-white p-4">
      <h2 className="mb-3 font-medium">Producción y entrega</h2>

      {activo ? (
        <ol className="mb-4 grid grid-cols-4 gap-1 text-center text-xs">
          {PASOS.map(([k, t], i) => (
            <li key={k} className={`rounded-md px-1 py-2 ${i < indice ? "bg-emerald-50 text-emerald-900" : i === indice ? "bg-tinta text-white" : "bg-papel text-veta"}`}>{t}</li>
          ))}
        </ol>
      ) : (
        <p className="mb-3 text-sm text-veta">
          {estado.etapa === "pausado" ? "Proyecto pausado." : estado.etapa === "cancelado" ? "Proyecto cancelado." : "Empieza cuando se completa el anticipo."}
        </p>
      )}

      {estado.faltaEvidencia && (
        <p className="mb-3 rounded-md bg-amber-50 p-2 text-sm text-amber-900">Entregado, falta evidencia: fotos o video del mueble instalado ({estado.fotos} de {estado.fotosMinimas} fotos).</p>
      )}

      {evidencias.length > 0 && (
        <ul className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {evidencias.map((e) => (
            <li key={e.id} className="relative">
              {e.ruta ? (
                <a href={`/archivos/${e.ruta}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/archivos/${e.ruta}`} alt={e.tipo === "terminado" ? "Terminado en taller" : "Instalado"} className="aspect-square w-full rounded-md border border-linea object-cover" />
                </a>
              ) : (
                <a href={e.enlace ?? "#"} target="_blank" rel="noreferrer" className="flex aspect-square w-full items-center justify-center rounded-md border border-linea bg-papel text-xs">▶ Video</a>
              )}
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">{e.tipo === "terminado" ? "Taller" : "Instalado"}</span>
            </li>
          ))}
        </ul>
      )}

      {activo && estado.etapa !== "cerrado" && (
        <form action={subirEvidencia.bind(null, proyectoId)} className="mb-4 space-y-3 rounded-lg bg-papel p-3">
          <div className="flex flex-wrap gap-2 text-sm">
            {(["terminado", "instalado"] as const).map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 rounded-full border border-linea bg-white px-3 py-1.5 has-checked:border-tinta has-checked:bg-tinta has-checked:text-white">
                <input type="radio" name="tipo" value={t} defaultChecked={t === tipoSugerido} className="sr-only" />
                {t === "terminado" ? "Terminado en taller" : "Instalado / entregado"}
              </label>
            ))}
          </div>
          <input type="file" name="fotos" accept="image/*" multiple className="block w-full text-sm" />
          <input name="video" placeholder="Enlace del video en Drive (opcional)" className="w-full rounded-md border border-linea bg-white px-3 py-2 text-sm" />
          <BotonEnviar texto="Guardar evidencia" pendiente="Subiendo…" />
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {estado.etapa === "en_produccion" && (
          <form action={terminado.bind(null, proyectoId)}>
            <button className="rounded-md border border-tinta px-4 py-2.5 text-sm font-medium hover:bg-tinta hover:text-white" disabled={estado.fotosTerminado === 0}
              title={estado.fotosTerminado === 0 ? "Sube al menos una foto del mueble terminado" : undefined}>Marcar terminado en taller</button>
          </form>
        )}
        {estado.etapa === "terminado" && (
          <form action={entregado.bind(null, proyectoId)} className="flex gap-2">
            <input type="date" name="fecha" defaultValue={hoyEnTaller()} className="rounded-md border border-linea px-3 py-2 text-sm" />
            <button className="rounded-md border border-tinta px-4 py-2.5 text-sm font-medium hover:bg-tinta hover:text-white">Marcar entregado</button>
          </form>
        )}
        {estado.etapa === "entregado" && (
          <form action={cerrar.bind(null, proyectoId)}>
            <button disabled={estado.faltantesParaCerrar.length > 0} className="rounded-md bg-pacific px-4 py-2.5 text-sm font-medium text-white hover:bg-pacific-oscuro disabled:opacity-40">
              Cerrar proyecto{estado.comision ? ` · comisión ${formatoPesos(estado.comision)}` : ""}
            </button>
          </form>
        )}
      </div>
      {estado.etapa === "entregado" && estado.faltantesParaCerrar.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-veta">{estado.faltantesParaCerrar.map((f) => <li key={f}>{f}</li>)}</ul>
      )}

      {esOmar && !["cerrado", "cancelado"].includes(estado.etapa) && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-veta">Pausar o cancelar (solo Omar)</summary>
          <div className="mt-2 space-y-2">
            {estado.etapa === "pausado" ? (
              <form action={reanudarProyecto.bind(null, proyectoId)}><button className="rounded-md border border-linea px-3 py-2">Reanudar</button></form>
            ) : (
              <form action={pausarProyecto.bind(null, proyectoId)} className="flex gap-2">
                <input name="motivo" placeholder="Motivo de la pausa" className="min-w-0 flex-1 rounded-md border border-linea px-3 py-2" />
                <button className="rounded-md border border-linea px-3 py-2">Pausar</button>
              </form>
            )}
            <form action={cancelarProyecto.bind(null, proyectoId)} className="flex gap-2">
              <input name="motivo" required placeholder="Motivo de la cancelación" className="min-w-0 flex-1 rounded-md border border-linea px-3 py-2" />
              <button className="rounded-md border border-pacific px-3 py-2 text-pacific">Cancelar proyecto</button>
            </form>
          </div>
        </details>
      )}
    </section>
  );
}
