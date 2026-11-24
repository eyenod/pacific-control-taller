import Link from "next/link";
import { base } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";

export const dynamic = "force-dynamic";

const TITULOS: Record<string, { titulo: string; ayuda: string }> = {
  color_sin_leyenda: { titulo: "Colores sin significado", ayuda: "Tonos fuera de la leyenda (rojo cancelado, verde finalizado, amarillo en proceso). Su estado sale de las fechas." },
  folio_repetido: { titulo: "Folios repetidos", ayuda: "El mismo número aparece más de una vez." },
  anticipo_mayor: { titulo: "Anticipo mayor que el total", ayuda: "Probablemente un dato cruzado." },
  comision: { titulo: "Comisión distinta del 3 %", ayuda: "" },
  fechas: { titulo: "Fechas al revés", ayuda: "La entrega quedó antes del anticipo." },
  monto: { titulo: "Texto donde va un monto", ayuda: "La celda tiene una nota en lugar de una cantidad." },
  folio: { titulo: "Folios escritos distinto", ayuda: "Se leyeron así; confirma que esté bien." },
  folio_vacio: { titulo: "Folios sin datos", ayuda: "Números apartados que no tienen proyecto." },
  folio_ilegible: { titulo: "Folios que no se pudieron leer", ayuda: "" },
  sin_folio: { titulo: "Renglones sin folio", ayuda: "" },
  continuacion: { titulo: "Renglones unidos al de arriba", ayuda: "" },
  fecha: { titulo: "Fechas interpretadas", ayuda: "Fechas sin año o con texto; se asumió lo más probable." },
};

interface Aviso { hoja: string; fila: number | null; folio_original: string | null; numero: number | null; tipo: string; detalle: string }

export default async function Revision() {
  const usuario = await requerirUsuario();
  const avisos = base().prepare("SELECT hoja, fila, folio_original, numero, tipo, detalle FROM avisos_importacion ORDER BY hoja DESC, fila")
    .all() as unknown as Aviso[];
  const ids = new Map(
    (base().prepare("SELECT id, numero, hoja_origen FROM proyectos").all() as Array<{ id: number; numero: number; hoja_origen: string }>)
      .map((p) => [`${p.hoja_origen}|${p.numero}`, p.id]),
  );
  const grupos = Object.keys(TITULOS)
    .map((tipo) => ({ tipo, lista: avisos.filter((a) => a.tipo === tipo) }))
    .filter((g) => g.lista.length > 0);

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight">Revisión del histórico</h1>
        <p className="mt-1 text-veta">Lo que encontramos al pasar el Excel al sistema. Nada se corrigió en silencio.</p>
        {grupos.length === 0 && <p className="mt-8 text-veta">Sin pendientes.</p>}
        {grupos.map((g) => (
          <details key={g.tipo} open={g.tipo !== "fecha" && g.tipo !== "continuacion"} className="mt-5 rounded-xl border border-linea bg-white">
            <summary className="cursor-pointer list-none px-4 py-3">
              <span className="font-medium">{TITULOS[g.tipo].titulo}</span>
              <span className="ml-2 rounded-full bg-papel px-2 py-0.5 text-sm text-veta">{g.lista.length}</span>
              {TITULOS[g.tipo].ayuda && <span className="block text-sm text-veta">{TITULOS[g.tipo].ayuda}</span>}
            </summary>
            <ul className="divide-y divide-linea border-t border-linea text-sm">
              {g.lista.map((a, i) => {
                const id = a.numero != null ? ids.get(`${a.hoja}|${a.numero}`) : undefined;
                const folio = a.folio_original ?? (a.numero != null ? String(a.numero) : null);
                return (
                  <li key={i} className="flex gap-3 px-4 py-2">
                    <span className="w-24 shrink-0 text-veta">{a.hoja}{a.fila ? ` · r${a.fila}` : ""}</span>
                    <span>
                      {folio && (id ? <Link href={`/proyectos/${id}`} className="mr-2 tabular-nums text-pacific underline-offset-2 hover:underline">{folio}</Link> : <span className="mr-2 tabular-nums">{folio}</span>)}
                      {a.detalle}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        ))}
      </main>
    </>
  );
}
