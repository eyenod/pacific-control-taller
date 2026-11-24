import { describe, expect, it } from "vitest";
import { abrirBase } from "@/lib/db";
import { crearProspecto, registrarContacto } from "@/lib/prospectos";
import { reporteDelMes } from "@/lib/reporte";

describe("reporte del mes", () => {
  it("cuenta clientes nuevos por canal y la mediana de respuesta", () => {
    const db = abrirBase(":memory:");
    const leska = { id: 2, usuario: "leska", nombre: "Leska", rol: "administracion" as const };
    db.exec("INSERT INTO usuarios (id, usuario, nombre, rol, clave_hash) VALUES (2,'leska','Leska','administracion','x')");
    const a = crearProspecto(db, { cliente: "A", descripcion: "X", canal: "whatsapp", responsableId: 2 }, leska);
    const b = crearProspecto(db, { cliente: "B", descripcion: "Y", canal: "instagram", responsableId: 2 }, leska);
    db.prepare("UPDATE proyectos SET creado_en = '2026-11-24 16:00:00', contactado_en = '2026-11-24 16:10:00' WHERE id = ?").run(a);
    db.prepare("UPDATE proyectos SET creado_en = '2026-11-24 16:00:00', contactado_en = '2026-11-24 16:30:00' WHERE id = ?").run(b);
    void registrarContacto;
    const r = reporteDelMes(db, "2026-11");
    expect(r.prospectos).toBe(2);
    expect(r.porCanal).toEqual({ whatsapp: 1, instagram: 1 });
    expect(r.respuestaMinutos).toBe(20);
  });
});
