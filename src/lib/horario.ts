/**
 * Horario del taller: lunes a viernes 9:00–18:00, sábado 9:00–12:00, domingo cerrado.
 * Bahía de Banderas y Puerto Vallarta están en UTC−6 todo el año (México quitó el horario de verano en 2022).
 */
const DESFASE_MS = -6 * 60 * 60 * 1000;

function local(d: Date) {
  const l = new Date(d.getTime() + DESFASE_MS);
  return { dia: l.getUTCDay(), minuto: l.getUTCHours() * 60 + l.getUTCMinutes(), base: Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - DESFASE_MS };
}

/** Ventana [abre, cierra] en minutos del día, o null si cierra. */
function ventana(dia: number): [number, number] | null {
  if (dia === 0) return null;
  if (dia === 6) return [9 * 60, 12 * 60];
  return [9 * 60, 18 * 60];
}

export function enHorario(d: Date): boolean {
  const { dia, minuto } = local(d);
  const v = ventana(dia);
  return v !== null && minuto >= v[0] && minuto < v[1];
}

/** Momento en que se cumplen `minutos` de horario de taller contados desde `inicio`. */
export function sumarMinutosHabiles(inicio: Date, minutos: number): Date {
  let t = inicio.getTime();
  let restan = minutos;
  for (let i = 0; i < 30 && restan > 0; i++) {
    const { dia, minuto, base } = local(new Date(t));
    const v = ventana(dia);
    if (!v || minuto >= v[1]) {
      t = base + 24 * 60 * 60 * 1000; // medianoche del día siguiente (hora local)
      continue;
    }
    const desde = Math.max(minuto, v[0]);
    const disponibles = v[1] - desde;
    if (restan <= disponibles) return new Date(base + (desde + restan) * 60_000);
    restan -= disponibles;
    t = base + 24 * 60 * 60 * 1000;
  }
  return new Date(t);
}
