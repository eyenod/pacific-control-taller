import { describe, expect, it } from "vitest";
import { cifrarClave, claveCorrecta, crearSesion, leerSesion } from "@/lib/sesion";

describe("sesión", () => {
  it("cifra y comprueba claves", () => {
    const h = cifrarClave("parota-123");
    expect(claveCorrecta("parota-123", h)).toBe(true);
    expect(claveCorrecta("parota-124", h)).toBe(false);
  });
  it("rechaza galletas alteradas o vencidas", () => {
    const g = crearSesion(2, 0);
    expect(leerSesion(g, 1000)).toBe(2);
    expect(leerSesion(g.replace(/^2/, "1"), 1000)).toBeNull();
    expect(leerSesion(g, Date.now() + 1e12)).toBeNull();
  });
});
