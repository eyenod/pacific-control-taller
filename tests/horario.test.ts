import { describe, expect, it } from "vitest";
import { enHorario, sumarMinutosHabiles } from "@/lib/horario";
import { enlaceWhatsApp, telefonoInternacional } from "@/lib/whatsapp";

// Horas en UTC: 15:00 UTC = 9:00 en Vallarta.
describe("horario del taller", () => {
  it("lunes 10:00 + 15 min = 10:15", () => {
    expect(sumarMinutosHabiles(new Date("2026-11-23T16:00:00Z"), 15).toISOString()).toBe("2026-11-23T16:15:00.000Z");
  });
  it("viernes 17:55 + 15 min = sábado 9:10", () => {
    expect(sumarMinutosHabiles(new Date("2026-11-27T23:55:00Z"), 15).toISOString()).toBe("2026-11-28T15:10:00.000Z");
  });
  it("sábado 11:50 + 15 min = lunes 9:05; domingo cerrado", () => {
    expect(sumarMinutosHabiles(new Date("2026-11-28T17:50:00Z"), 15).toISOString()).toBe("2026-11-30T15:05:00.000Z");
    expect(enHorario(new Date("2026-11-29T18:00:00Z"))).toBe(false);
  });
  it("mensaje de noche cuenta desde las 9 del día siguiente", () => {
    expect(sumarMinutosHabiles(new Date("2026-11-24T04:00:00Z"), 15).toISOString()).toBe("2026-11-24T15:15:00.000Z");
  });
});

describe("WhatsApp", () => {
  it("normaliza teléfonos de México", () => {
    expect(telefonoInternacional("322 215 3521")).toBe("523222153521");
    expect(telefonoInternacional("+52 1 322 215 3521")).toBe("523222153521");
    expect(telefonoInternacional("123")).toBeNull();
    expect(enlaceWhatsApp("3222153521", "Hola")).toBe("https://wa.me/523222153521?text=Hola");
  });
});
