import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/db";
import { crearProyecto } from "@/lib/cotizacion/documentos";
import { respaldar, verificarRespaldo } from "@/lib/entrega/respaldo";

describe("respaldo", () => {
  it("copia la base verificada, empaca las fotos y conserva solo los últimos días", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pacific-"));
    const db = abrirBase(path.join(dir, "pacific.db"));
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (1,'omar','Omar','dueno','x')");
    crearProyecto(db, { cliente: "C", descripcion: "Mesa" }, { id: 1, usuario: "omar", nombre: "Omar", rol: "dueno" });
    const archivos = path.join(dir, "archivos");
    mkdirSync(archivos);
    writeFileSync(path.join(archivos, "foto.jpg"), "x");
    const destino = path.join(dir, "respaldos");
    for (const fecha of ["2026-11-20", "2026-11-21", "2026-11-22"]) respaldar(db, { destino, archivos, fecha, conservar: 2 });
    const r = respaldar(db, { destino, archivos, fecha: "2026-11-23", conservar: 2 });
    expect(r.integridad).toBe("ok");
    expect(verificarRespaldo(r.base).proyectos).toBe(1);
    expect(readdirSync(destino).sort()).toEqual([
      "archivos-2026-11-22.tar.gz", "archivos-2026-11-23.tar.gz", "pacific-2026-11-22.db", "pacific-2026-11-23.db",
    ]);
  });
});
