import Link from "next/link";
import { base, parametro } from "@/lib/db";
import { requerirUsuario } from "@/lib/acceso";
import { Encabezado } from "@/componentes/Encabezado";
import { ImagenPintarron, VistaPreviaImagen, type DatosImagen } from "@/componentes/ImagenPintarron";
import { bloquesEnCola, lunesDe, nombreCorto, proximoInicio, semanas, semaforoEn, type Color, type Semana } from "@/lib/semaforo";
import { MESES, fechaLarga, hoyEnTaller, sumarDias, type Fecha } from "@/lib/fechas";

export const dynamic = "force-dynamic";

const FONDO: Record<Color, string> = { verde: "bg-emerald-500", amarillo: "bg-amber-400", rojo: "bg-pacific" };
const SUAVE: Record<Color, string> = { verde: "bg-emerald-50 border-emerald-200", amarillo: "bg-amber-50 border-amber-200", rojo: "bg-red-50 border-red-200" };
const NOMBRE: Record<Color, string> = { verde: "Verde", amarillo: "Amarillo", rojo: "Rojo" };

const corta = (f: Fecha) => { const [, m, d] = f.split("-").map(Number); return `${d} ${MESES[m - 1].slice(0, 3)}`; };
const rango = (s: Semana) => `${corta(s.inicio)} – ${corta(s.fin)}`;
const areaTexto = (a: number, p: number) => (a && p ? "Armado y pintura" : a ? "Armado" : "Pintura");

function imagenSemana(s: Semana): DatosImagen {
  return {
    titulo: `Semana ${rango(s)}`,
    subtitulo: `Semáforo ${NOMBRE[s.semaforo.color].toLowerCase()} · en cola: armado ${s.semaforo.armado} h, pintura ${s.semaforo.pintura} h · esta semana ${s.armado + s.pintura} de ${s.capacidad} h`,
    color: s.semaforo.color,
    encabezados: ["Folio", "Cliente", "Mueble", "Área", "Horas", "Anticipo → entrega"],
    filas: s.bloques.map((b) => ({
      celdas: [String(b.numero), nombreCorto(b.cliente), b.mueble, areaTexto(b.armadoSemana, b.pinturaSemana),
        `${Math.round(b.armadoSemana + b.pinturaSemana)} h`, b.atrasado ? "Atrasado" : `${b.anticipo ? corta(b.anticipo) : "—"} → ${corta(b.entrega)}`],
    })),
    archivo: `pacific-semana-${s.inicio}.png`,
  };
}

function imagenPeriodo(titulo: string, lista: Semana[], archivo: string): DatosImagen {
  const color = lista.reduce<Color>((c, s) => (s.semaforo.color === "rojo" || c === "rojo" ? "rojo" : s.semaforo.color === "amarillo" || c === "amarillo" ? "amarillo" : "verde"), "verde");
  return {
    titulo,
    subtitulo: `${lista.length} semanas · horas de trabajo por semana y proyectos en taller`,
    color,
    encabezados: ["Semana", "Armado", "Pintura", "Proyectos"],
    filas: lista.map((s) => ({
      color: s.semaforo.color,
      celdas: [rango(s), `${s.armado} h`, `${s.pintura} h`, s.bloques.map((b) => b.numero).join(", ") || "—"],
    })),
    archivo,
  };
}

export default async function Semaforo({ searchParams }: { searchParams: Promise<{ vista?: string; desde?: string }> }) {
  const usuario = await requerirUsuario();
  const { vista = "semana", desde } = await searchParams;
  const db = base();
  const hoy = hoyEnTaller();
  const capacidad = Number(parametro(db, "horas_semana"));
  const bloques = bloquesEnCola(db, hoy);
  const ahora = semaforoEn(bloques, hoy);
  const ancla = desde && /^\d{4}-\d{2}-\d{2}$/.test(desde) ? desde : hoy;
  const supuestos = bloques.filter((b) => b.tipoSupuesto);
  const atrasados = bloques.filter((b) => b.atrasado);

  let lista: Semana[];
  let titulo: string;
  let anterior: Fecha;
  let siguiente: Fecha;
  if (vista === "ano") {
    const anio = Number(ancla.slice(0, 4));
    lista = semanas(bloques, `${anio}-01-01`, 53, capacidad).filter((s) => s.inicio.slice(0, 4) === String(anio) || s.fin.slice(0, 4) === String(anio));
    titulo = `Año ${anio}`;
    anterior = `${anio - 1}-01-01`;
    siguiente = `${anio + 1}-01-01`;
  } else if (vista === "mes") {
    const [a, m] = ancla.split("-").map(Number);
    const primero = `${a}-${String(m).padStart(2, "0")}-01`;
    lista = semanas(bloques, primero, 6, capacidad).filter((s) => s.inicio.slice(0, 7) === primero.slice(0, 7) || s.fin.slice(0, 7) === primero.slice(0, 7));
    titulo = `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} ${a}`;
    anterior = m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
    siguiente = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  } else {
    lista = semanas(bloques, ancla, 1, capacidad);
    titulo = `Semana ${rango(lista[0])}`;
    anterior = sumarDias(lunesDe(ancla), -7);
    siguiente = sumarDias(lunesDe(ancla), 7);
  }
  const imagen = vista === "semana" ? imagenSemana(lista[0]) : imagenPeriodo(titulo, lista, `pacific-${vista}-${ancla.slice(0, 7)}.png`);
  const pestana = (v: string, t: string) => (
    <Link href={`/semaforo?vista=${v}&desde=${ancla}`} className={`rounded-full px-4 py-1.5 ${vista === v ? "bg-tinta text-white" : ""}`}>{t}</Link>
  );

  return (
    <>
      <Encabezado usuario={usuario} />
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6">
        <h1 className="mb-4 text-2xl font-semibold tracking-tight">Semáforo del taller</h1>

        <section className={`mb-6 grid gap-4 rounded-xl border p-4 sm:grid-cols-[auto_1fr] ${SUAVE[ahora.color]}`}>
          <div className="flex items-center gap-3">
            <span className={`h-14 w-14 rounded-full ${FONDO[ahora.color]}`} aria-hidden="true" />
            <div>
              <p className="text-sm text-veta">Hoy</p>
              <p className="text-2xl font-semibold">{NOMBRE[ahora.color]}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <p><span className="block text-veta">Armado en cola</span><span className={`font-semibold ${ahora.colorArmado === "rojo" ? "text-pacific" : ""}`}>{ahora.armado} h</span></p>
            <p><span className="block text-veta">Pintura en cola</span><span className={`font-semibold ${ahora.colorPintura === "rojo" ? "text-pacific" : ""}`}>{ahora.pintura} h</span></p>
            <p><span className="block text-veta">Proyectos en cola</span><span className="font-semibold">{ahora.proyectos}</span></p>
            <p><span className="block text-veta">¿Trabajos chicos?</span><span className="font-semibold">{ahora.aceptaChicos ? "Sí" : "No, solo en verde"}</span></p>
          </div>
          <div className="text-sm sm:col-span-2">
            <span className="text-veta">Puede empezar uno nuevo: </span>
            {(["chico", "mediano", "grande"] as const).map((t, i) => (
              <span key={t}>{i > 0 && " · "}{t} {fechaLarga(proximoInicio(bloques, hoy, t))}</span>
            ))}
          </div>
          {ahora.avisoPocaCola && <p className="rounded-md bg-white/70 p-2 text-sm sm:col-span-2">Quedan menos de 2 proyectos en cola: buen momento para cerrar cotizaciones.</p>}
        </section>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 rounded-full border border-linea bg-white p-0.5 text-sm">
            {pestana("semana", "Semana")}{pestana("mes", "Mes")}{pestana("ano", "Año")}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Link href={`/semaforo?vista=${vista}&desde=${anterior}`} className="rounded-md border border-linea px-3 py-1.5" aria-label="Anterior">←</Link>
            <span className="font-medium">{titulo}</span>
            <Link href={`/semaforo?vista=${vista}&desde=${siguiente}`} className="rounded-md border border-linea px-3 py-1.5" aria-label="Siguiente">→</Link>
            <Link href={`/semaforo?vista=${vista}`} className="text-veta underline">Hoy</Link>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-linea bg-white p-3">
          <p className="mb-2 text-sm font-medium">Para el pintarrón</p>
          <ImagenPintarron datos={imagen} />
          <div className="mt-3"><VistaPreviaImagen datos={imagen} /></div>
        </div>

        {vista === "semana" ? (
          <section className="rounded-xl border border-linea bg-white">
            <div className="flex items-center justify-between border-b border-linea p-4">
              <p className="text-sm">Esta semana: <span className="font-semibold">{lista[0].armado + lista[0].pintura} h</span> de {capacidad} h
                <span className="text-veta"> · armado {lista[0].armado} h · pintura {lista[0].pintura} h</span></p>
              <span className={`h-4 w-4 rounded-full ${FONDO[lista[0].semaforo.color]}`} title={`Semáforo ${lista[0].semaforo.color}`} />
            </div>
            {lista[0].bloques.length === 0 ? <p className="p-6 text-center text-veta">Sin trabajos esta semana.</p> : (
              <ul className="divide-y divide-linea">
                {lista[0].bloques.map((b) => (
                  <li key={b.proyectoId}>
                    <Link href={`/proyectos/${b.proyectoId}`} className="grid grid-cols-[4rem_1fr_auto] items-center gap-3 px-4 py-3 hover:bg-papel">
                      <span className="font-semibold tabular-nums text-pacific">{b.numero}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{nombreCorto(b.cliente)} · {b.mueble}</span>
                        <span className="block text-sm text-veta">{areaTexto(b.armadoSemana, b.pinturaSemana)} · {b.tipo}{b.tipoSupuesto ? " (supuesto)" : ""} · {b.atrasado ? <span className="text-pacific">entrega atrasada</span> : `entrega ${corta(b.entrega)}`}</span>
                      </span>
                      <span className="text-right text-sm tabular-nums">{Math.round(b.armadoSemana + b.pinturaSemana)} h</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section className="overflow-x-auto rounded-xl border border-linea bg-white">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-linea text-left text-veta">
                <th className="p-3 font-normal">Lunes</th><th className="hidden p-3 font-normal sm:table-cell">Carga</th><th className="p-3 font-normal">Armado</th><th className="p-3 font-normal">Pintura</th><th className="p-3 font-normal">Proyectos</th>
              </tr></thead>
              <tbody>
                {lista.map((s) => {
                  const carga = Math.min(100, Math.round(((s.armado + s.pintura) / s.capacidad) * 100));
                  return (
                    <tr key={s.inicio} className="border-b border-linea last:border-0">
                      <td className="p-3"><Link href={`/semaforo?vista=semana&desde=${s.inicio}`} className="flex items-center gap-2 hover:underline">
                        <span className={`h-3 w-3 shrink-0 rounded-full ${FONDO[s.semaforo.color]}`} /><span className="whitespace-nowrap">{corta(s.inicio)}</span></Link></td>
                      <td className="hidden p-3 sm:table-cell"><div className="h-2 w-24 rounded-full bg-papel"><div className="h-2 rounded-full bg-tinta" style={{ width: `${carga}%` }} /></div></td>
                      <td className="p-3 tabular-nums">{s.armado} h</td>
                      <td className="p-3 tabular-nums">{s.pintura} h</td>
                      <td className="p-3 tabular-nums">{s.bloques.map((b) => b.numero).join(", ") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {atrasados.length > 0 && (
          <p className="mt-4 text-sm text-pacific-oscuro">
            {atrasados.length} proyecto(s) ya pasaron su fecha de entrega y siguen en taller; se cuenta su pintura en esta semana: {atrasados.map((b) => b.numero).join(", ")}.
          </p>
        )}
        {supuestos.length > 0 && (
          <p className="mt-4 text-sm text-veta">
            {supuestos.length} proyecto(s) sin tamaño definido se contaron como medianos: {supuestos.map((b) => b.numero).join(", ")}.
          </p>
        )}
        <p className="mt-2 text-xs text-veta">Valores provisionales: rojo desde 200 h en cola por área, amarillo desde 100 h. Horas por tamaño y capacidad ({capacidad} h/semana) en Configuración.</p>
      </main>
    </>
  );
}
