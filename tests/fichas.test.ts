import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { crearProyecto } from "@/lib/cotizacion/documentos";
import { crearFicha, fichaDe, guardarFicha, guardarMetodo, metodos } from "@/lib/fichas";
import type { Usuario } from "@/lib/sesion";

const omar: Usuario = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" };
const leska: Usuario = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" };

describe("fichas técnicas", () => {
  it("solo Omar edita el catálogo; la ficha usa un método", () => {
    const db = abrirBase(":memory:");
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x'), (2,'leska','Leska','administracion','x')");
    expect(() => guardarMetodo(db, { nombre: "Caja y frente", pasos: "", materiales: "", herrajes: "", acabado: "" }, leska)).toThrow(/Omar/);
    const m = guardarMetodo(db, { nombre: "Caja y frente", pasos: "Cortar\nArmar", materiales: "Triplay 18 mm", herrajes: "Bisagras", acabado: "Laca" }, omar);
    expect(metodos(db)).toHaveLength(1);
    const pid = crearProyecto(db, { cliente: "C", descripcion: "Credenza" }, leska);
    const id = crearFicha(db, pid, leska);
    guardarFicha(db, id, { ...fichaDe(db, pid)!.datos, metodoId: m, medidas: "160 × 45 × 75" });
    expect(fichaDe(db, pid)!.datos.metodoId).toBe(m);
  });
});
