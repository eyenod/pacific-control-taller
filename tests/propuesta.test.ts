import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import { agregarFotosEspacio } from "@/lib/prospectos";
import { crearPropuesta, diferenciaConCotizacion, guardarPropuesta, propuestaDe, totalesPropuesta } from "@/lib/propuesta";
import type { Usuario } from "@/lib/sesion";

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };

describe("propuesta", () => {
  it("nace de la cotización final y cuadra con su total", () => {
    const db = abrirBase(":memory:");
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x')");
    const pid = crearProyecto(db, { cliente: "C", descripcion: "Camas Murphy" }, omar);
    agregarFotosEspacio(db, pid, ["a.jpg", "b.jpg"], omar);
    const cot = abrirBorrador(db, pid, omar);
    guardarBorrador(db, cot, { ...documento(db, cot)!.datos, materiales: [{ descripcion: "Herrajes", cantidad: 4, precioUnitario: 1234567 }], envio: 500000 }, omar);
    aprobar(db, cot, omar);
    const id = crearPropuesta(db, pid, omar);
    const p = propuestaDe(db, pid)!;
    expect(p.id).toBe(id);
    expect(totalesPropuesta(p.datos).total).toBe(documento(db, cot)!.total_centavos);
    expect(diferenciaConCotizacion(db, pid, p.datos)).toBeNull();
    guardarPropuesta(db, id, { ...p.datos, laminas: [...p.datos.laminas, { nombre: "Marco de puerta", cantidad: 1, medidas: "", materiales: "", descripcion: "", imagen: null, precioUnitario: 250000 }] });
    expect(diferenciaConCotizacion(db, pid, propuestaDe(db, pid)!.datos)).toBe(290000); // 2,500 + 16 % de IVA
  });

  it("reproduce la lámina de inversión de la propuesta del 23 nov", () => {
    const t = totalesPropuesta({ titulo: "", ivaPct: 16, envio: 500000, laminas: [
      ["Clósets corredizos", 2, 2360000], ["Camas Murphy", 4, 5332500], ["Credenzas", 4, 1365625], ["Marco de puerta", 1, 250000],
    ].map(([nombre, cantidad, precioUnitario]) => ({ nombre: String(nombre), cantidad: Number(cantidad), precioUnitario: Number(precioUnitario), medidas: "", materiales: "", descripcion: "", imagen: null })) });
    expect(t.total).toBe(37344500);
  });
});
