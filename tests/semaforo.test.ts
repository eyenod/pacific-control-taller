import { describe, expect, it } from "vitest";
import { colaDesde, colorDe, lunesDe, proximoInicio, semaforoEn, semanas, nombreCorto, type Bloque } from "@/lib/semaforo";

const bloque = (n: number, tipo: Bloque["tipo"], inicio: string, entrega: string, armado: number, pintura: number, cambio: string): Bloque => ({
  proyectoId: n, numero: n, cliente: "Cliente Demo", mueble: "Mueble", tipo, tipoSupuesto: false, atrasado: false, inicio, entrega, anticipo: inicio, armado, pintura, cambio,
});

describe("semáforo", () => {
  it("umbrales: <100 verde, 100–199 amarillo, ≥200 rojo", () => {
    expect([colorDe(99), colorDe(100), colorDe(199), colorDe(200)]).toEqual(["verde", "amarillo", "amarillo", "rojo"]);
  });

  it("la cola baja conforme pasan los días y suma todas las horas al inicio", () => {
    const b = [bloque(1, "mediano", "2026-11-30", "2026-12-28", 30, 20, "2026-12-14")];
    expect(colaDesde(b, "2026-11-30")).toEqual({ armado: 30, pintura: 20 });
    expect(colaDesde(b, "2026-12-14")).toEqual({ armado: 0, pintura: 20 });
    expect(colaDesde(b, "2026-12-28")).toEqual({ armado: 0, pintura: 0 });
  });

  it("un proyecto grande fuera de Vallarta encima de la cola pone el taller en rojo y cierra la puerta a chicos", () => {
    const cola = [
      bloque(1, "grande", "2026-11-30", "2027-01-25", 66, 44, "2026-12-28"),
      bloque(2, "grande", "2026-11-30", "2027-01-25", 66, 44, "2026-12-28"),
      bloque(3, "mediano", "2026-11-30", "2027-01-04", 30, 20, "2026-12-14"),
    ];
    const antes = semaforoEn(cola, "2026-11-30");
    expect(antes.armado).toBe(162);
    expect(antes.color).toBe("amarillo");
    expect(antes.aceptaChicos).toBe(false);
    const culiacan = bloque(4, "grande", "2026-11-30", "2027-02-08", 66, 44, "2027-01-04");
    expect(semaforoEn([...cola, culiacan], "2026-11-30").color).toBe("rojo");
    expect(proximoInicio([...cola, culiacan], "2026-11-30", "chico")).not.toBe("2026-11-30");
  });

  it("menos de 2 proyectos en cola: aviso", () => {
    expect(semaforoEn([bloque(1, "chico", "2026-11-30", "2026-12-14", 11, 7, "2026-12-07")], "2026-11-30").avisoPocaCola).toBe(true);
  });

  it("semanas de lunes a sábado con horas por proyecto", () => {
    expect(lunesDe("2026-11-26")).toBe("2026-11-23");
    const b = [bloque(1, "mediano", "2026-11-30", "2026-12-28", 30, 20, "2026-12-14")];
    const s = semanas(b, "2026-11-30", 4, 55);
    expect(s.map((x) => x.inicio)).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(s[0].armado + s[1].armado).toBe(30);
    expect(s[2].pintura + s[3].pintura).toBe(20);
    expect(s[0].bloques[0].armadoSemana).toBe(15);
  });

  it("nombre corto para el pintarrón", () => {
    expect(nombreCorto("Mónica Atardecer Ruiz")).toBe("Mónica A.");
  });
});
