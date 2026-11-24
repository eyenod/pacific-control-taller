import { describe, expect, it } from "vitest";
import { abrirBase, parametro } from "@/lib/db";

describe("base de datos", () => {
  it("crea el esquema y los parámetros de Omar", () => {
    const db = abrirBase(":memory:");
    expect(parametro(db, "iva_pct")).toBe("16");
    expect(parametro(db, "horas_semana")).toBe("55");
    expect(parametro(db, "esquema_grande")).toBe("50,30,20");
  });

  it("no repite folios nuevos, pero acepta duplicados importados", () => {
    const db = abrirBase(":memory:");
    const ins = db.prepare("INSERT INTO proyectos (numero, importado) VALUES (?, ?)");
    ins.run(1084, 1);
    ins.run(1084, 1);
    ins.run(1200, 0);
    expect(() => ins.run(1200, 0)).toThrow();
  });

  it("rechaza pagos en cero y formas de pago fuera de la lista", () => {
    const db = abrirBase(":memory:");
    const { lastInsertRowid } = db.prepare("INSERT INTO proyectos (numero) VALUES (1300)").run();
    const pago = db.prepare(
      "INSERT INTO pagos (proyecto_id, concepto, monto_centavos, fecha, forma) VALUES (?, ?, ?, ?, ?)",
    );
    expect(() => pago.run(lastInsertRowid, "anticipo", 0, "2026-11-23", "transferencia")).toThrow();
    expect(() => pago.run(lastInsertRowid, "anticipo", 100, "2026-11-23", "cheque")).toThrow();
    pago.run(lastInsertRowid, "anticipo", 100, "2026-11-23", "mercado_pago");
  });
});
