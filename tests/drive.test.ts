import { describe, expect, it } from "vitest";
import { mkdtempSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/db";
import { abrirBorrador, aprobar, crearProyecto, documento, guardarBorrador } from "@/lib/cotizacion/documentos";
import { agregarFotosEspacio } from "@/lib/prospectos";
import { destinoLocal, pendientesDeSubir, sincronizar } from "@/lib/entrega/drive";

describe("copia al Drive", () => {
  it("sube los PDF aprobados y las fotos por folio, una sola vez", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "drive-"));
    process.env.PACIFIC_ARCHIVOS = path.join(dir, "archivos");
    const db = abrirBase(":memory:");
    const omar = { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" as const };
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x')");
    const pid = crearProyecto(db, { cliente: "Ana Ruiz", descripcion: "Mesa" }, omar);
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(path.join(dir, "archivos", "proyectos", "1", "espacio"), { recursive: true });
    for (const n of ["a.jpg", "b.jpg"]) writeFileSync(path.join(dir, "archivos", "proyectos", "1", "espacio", n), "foto");
    agregarFotosEspacio(db, pid, ["proyectos/1/espacio/a.jpg", "proyectos/1/espacio/b.jpg"], omar);
    const cot = abrirBorrador(db, pid, omar);
    guardarBorrador(db, cot, { ...documento(db, cot)!.datos, materiales: [{ descripcion: "Parota", cantidad: 1, precioUnitario: 100000 }] }, omar);
    expect(pendientesDeSubir(db).map((e) => e.archivo).filter((a) => a.endsWith(".pdf"))).toEqual([]); // borrador no se sube
    aprobar(db, cot, omar);

    const destino = destinoLocal(path.join(dir, "drive"));
    const r = await sincronizar(db, destino, async () => new TextEncoder().encode("%PDF-prueba"));
    expect(r).toEqual({ subidos: 3, errores: [] });
    const carpeta = path.join(dir, "drive", "Control del taller", "1 Ana Ruiz");
    expect(existsSync(path.join(carpeta, "1.F cot.pdf"))).toBe(true);
    expect(readdirSync(path.join(carpeta, "Espacio")).sort()).toEqual(["a.jpg", "b.jpg"]);
    expect((await sincronizar(db, destino, async () => new Uint8Array())).subidos).toBe(0);
    delete process.env.PACIFIC_ARCHIVOS;
  });
});
