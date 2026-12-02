import { describe, expect, it } from "vitest";
import { COPY } from "../src/features/rent-simulator/copy";
import { createDefaultInput } from "../src/features/rent-simulator/defaults";
import { validateInput } from "../src/features/rent-simulator/engine";
import { flagIssues, issueMessage, uniqueMessages } from "../src/features/rent-simulator/flags";

describe("avisos de validación en la interfaz", () => {
  it("marca la superficie arrendada que excede la categoría", () => {
    const input = createDefaultInput();
    input.lines[0].hectares = 700; // agrícola: 670 disponibles
    input.lines[1].hectares = 300; // el total arrendado (1.000 ha) no excede la superficie total
    const issues = validateInput(input);
    const f = flagIssues(issues, input);
    expect(f.hectares.has("agricola")).toBe(true);
    expect(f.hectares.has("monte")).toBe(false);
    const msg = uniqueMessages(issues, COPY["es-AR"], "es-AR", "error").join(" ");
    expect(msg).toContain("agrícola");
    expect(msg).toContain("700");
    expect(msg).toContain("670");
  });

  it("marca la cotización faltante y el tipo de cambio", () => {
    const input = createDefaultInput();
    input.quotes.soja = { ...input.quotes.soja!, currency: "ARS" };
    const f = flagIssues(validateInput(input), input);
    expect(f.fx).toBe(true);
    const missing = createDefaultInput();
    delete missing.quotes.soja;
    expect(flagIssues(validateInput(missing), missing).quotes.has("soja")).toBe(true);
  });

  it("todos los códigos tienen mensaje en los tres idiomas, sin llaves sin reemplazar", () => {
    const input = createDefaultInput();
    input.acquisitionPriceUsd = -1;
    input.years = 11;
    input.surface.monte = 900;
    input.lines[0].hectares = 900;
    input.quotes.soja!.priceByYear = [0, 0, 0];
    for (const locale of ["es-AR", "en-US", "pt-BR"] as const) {
      const c = COPY[locale];
      for (const code of Object.keys(c.issues) as (keyof typeof c.issues)[]) {
        const text = issueMessage({ code, severity: "error", value: 12, max: 10, category: "agricola", product: "soja" }, c, locale);
        expect(text.length).toBeGreaterThan(10);
        expect(text).not.toMatch(/\{\w+\}/);
      }
      expect(uniqueMessages(validateInput(input), c, locale, "error").length).toBeGreaterThan(2);
    }
  });

  it("los tres idiomas tienen exactamente las mismas claves de texto", () => {
    const shape = (o: unknown, prefix = ""): string[] =>
      typeof o === "object" && o !== null && !Array.isArray(o)
        ? Object.entries(o).flatMap(([k, v]) => shape(v, `${prefix}${k}.`))
        : [prefix];
    const es = shape(COPY["es-AR"]).sort();
    expect(shape(COPY["en-US"]).sort()).toEqual(es);
    expect(shape(COPY["pt-BR"]).sort()).toEqual(es);
    expect(COPY["en-US"].report.methodologyItems).toHaveLength(COPY["es-AR"].report.methodologyItems.length);
    expect(COPY["pt-BR"].report.methodologyItems).toHaveLength(COPY["es-AR"].report.methodologyItems.length);
  });
});

describe("nombre de los arrendamientos", () => {
  it("sin nombre escrito usa la categoría en el idioma activo", async () => {
    const { lineName } = await import("../src/features/rent-simulator/names");
    const input = createDefaultInput();
    expect(input.lines.every((l) => l.label === "")).toBe(true);
    expect(lineName(input, 0, COPY["es-AR"])).toBe("Agrícola");
    expect(lineName(input, 0, COPY["en-US"])).toBe("Cropland");
    expect(lineName(input, 1, COPY["pt-BR"])).toBe("Mata");
  });

  it("numera las líneas sin nombre que comparten categoría y respeta el nombre escrito", async () => {
    const { lineName } = await import("../src/features/rent-simulator/names");
    const input = createDefaultInput();
    input.lines.push({ ...input.lines[0], id: "x", label: "" });
    expect(lineName(input, 0, COPY["es-AR"])).toBe("Agrícola 1");
    expect(lineName(input, 2, COPY["es-AR"])).toBe("Agrícola 2");
    input.lines[2].label = "Lote norte";
    expect(lineName(input, 2, COPY["es-AR"])).toBe("Lote norte");
    expect(lineName(input, 0, COPY["es-AR"])).toBe("Agrícola");
  });
});
