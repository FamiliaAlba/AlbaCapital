import { describe, expect, it } from "vitest";
import { createDefaultInput } from "../src/features/rent-simulator/defaults";
import { MAX_LINES, simulate, validateInput } from "../src/features/rent-simulator/engine";
import {
  addLine,
  removeLine,
  resizeSeries,
  setCanonAllYears,
  setCanonYear,
  setExpensesFixed,
  setQuoteField,
  setQuotePrice,
  setYears,
  updateLine,
  usedProducts,
  withAcquisition,
  withSoyPrice,
} from "../src/features/rent-simulator/inputOps";

describe("duración del contrato", () => {
  it("alargar el contrato repite el último valor de cada serie", () => {
    const next = setYears(createDefaultInput(), 5);
    expect(next.years).toBe(5);
    expect(next.lines[0].canonByYear).toEqual([3.25, 3.75, 4.25, 4.25, 4.25]);
    expect(next.quotes.soja!.priceByYear).toHaveLength(5);
    expect(next.expenses.fixedUsdByYear).toHaveLength(5);
    expect(simulate(next).valid).toBe(true);
  });

  it("acortarlo recorta las series y respeta el rango de 1 a 10", () => {
    const next = setYears(createDefaultInput(), 1);
    expect(next.lines[0].canonByYear).toEqual([3.25]);
    expect(setYears(createDefaultInput(), 99).years).toBe(10);
    expect(setYears(createDefaultInput(), -3).years).toBe(1);
    const same = createDefaultInput();
    expect(setYears(same, Number.NaN)).toBe(same);
  });

  it("el horizonte patrimonial acompaña al contrato solo si estaba atado a él", () => {
    expect(setYears(createDefaultInput(), 5).appreciation.horizonYears).toBe(5);
    const custom = createDefaultInput();
    custom.appreciation.horizonYears = 8;
    expect(setYears(custom, 5).appreciation.horizonYears).toBe(8);
  });

  it("resizeSeries no modifica el arreglo original", () => {
    const a = [1, 2];
    expect(resizeSeries(a, 4)).toEqual([1, 2, 2, 2]);
    expect(a).toEqual([1, 2]);
  });
});

describe("arrendamientos", () => {
  it("agregar una línea crea su cotización y deja el cálculo pendiente de datos", () => {
    const next = addLine(createDefaultInput());
    expect(next.lines).toHaveLength(3);
    expect(new Set(next.lines.map((l) => l.id)).size).toBe(3);
    expect(next.lines[2].canonByYear).toHaveLength(3);
    // 0 ha y canon 0: es válida y no suma ingresos
    expect(simulate(next).valid).toBe(true);
  });

  it("no pasa del máximo de líneas", () => {
    let input = createDefaultInput();
    for (let i = 0; i < 30; i++) input = addLine(input);
    expect(input.lines).toHaveLength(MAX_LINES);
    expect(new Set(input.lines.map((l) => l.id)).size).toBe(MAX_LINES);
  });

  it("quitar una línea no deja ids repetidos al agregar otra", () => {
    let input = addLine(addLine(createDefaultInput()));
    input = removeLine(input, "l3");
    input = addLine(input);
    expect(new Set(input.lines.map((l) => l.id)).size).toBe(input.lines.length);
  });

  it("cambiar de producto crea la cotización faltante y la validación la señala", () => {
    const input = updateLine(createDefaultInput(), "agricola", { product: "maiz" });
    expect(input.quotes.maiz).toBeDefined();
    expect(validateInput(input).some((i) => i.code === "quote_invalid" && i.product === "maiz")).toBe(true);
    const priced = setQuotePrice(input, "maiz", 200);
    expect(simulate(priced).valid).toBe(true);
  });

  it("el ganado se cotiza por kilo por defecto", () => {
    const input = updateLine(createDefaultInput(), "monte", { product: "ganado" });
    expect(input.quotes.ganado!.priceUnit).toBe("kg");
  });

  it("modifica el canon de un año o de todos", () => {
    let input = setCanonYear(createDefaultInput(), "agricola", 1, 5);
    expect(input.lines[0].canonByYear).toEqual([3.25, 5, 4.25]);
    input = setCanonAllYears(input, "agricola", 4);
    expect(input.lines[0].canonByYear).toEqual([4, 4, 4]);
  });

  it("detecta los productos que realmente usan cotización", () => {
    expect(usedProducts(createDefaultInput())).toEqual(["soja"]);
    const input = updateLine(createDefaultInput(), "agricola", { unit: "usd_ha" });
    const still = usedProducts(updateLine(input, "monte", { unit: "usd_ha" }));
    expect(still).toEqual([]);
  });
});

describe("cotizaciones, gastos y datos de la tarjeta", () => {
  it("fija una cotización distinta para un solo año", () => {
    const input = setQuotePrice(createDefaultInput(), "soja", 400, 2);
    expect(input.quotes.soja!.priceByYear).toEqual([356.03, 356.03, 400]);
    expect(input.quotes.soja!.source).toBe("manual");
  });

  it("cambiar la moneda o la fecha marca la cotización como carga manual", () => {
    const input = setQuoteField(createDefaultInput(), "soja", { currency: "ARS", asOf: "2026-12-01" });
    expect(input.quotes.soja!.currency).toBe("ARS");
    expect(input.quotes.soja!.asOf).toBe("2026-12-01");
    expect(input.quotes.soja!.source).toBe("manual");
  });

  it("los gastos fijos se aplican a todos los años", () => {
    expect(setExpensesFixed(createDefaultInput(), 500).expenses.fixedUsdByYear).toEqual([500, 500, 500]);
  });

  it("la tarjeta cambia solo la cotización de soja y el valor de adquisición", () => {
    const base = createDefaultInput();
    const next = withAcquisition(withSoyPrice(base, 400), 4_000_000);
    expect(next.quotes.soja!.priceByYear).toEqual([400, 400, 400]);
    expect(next.acquisitionPriceUsd).toBe(4_000_000);
    expect(base.quotes.soja!.priceByYear[0]).toBe(356.03); // el original no se toca
    const out = simulate(next);
    expect(out.valid).toBe(true);
  });
});

describe("filtro por grano y cotización automática", () => {
  it("pasa los arrendamientos en especie al grano elegido y usa su cotización", async () => {
    const { withGrain } = await import("../src/features/rent-simulator/inputOps");
    const next = withGrain(createDefaultInput(), "maiz", 200);
    expect(next.lines.every((l) => l.product === "maiz")).toBe(true);
    expect(next.quotes.maiz!.priceByYear).toEqual([200, 200, 200]);
    const out = simulate(next);
    expect(out.valid).toBe(true);
    // 763,65 t × USD 200
    if (out.valid) expect(out.result.base.totals.grossUsd).toBeCloseTo(763.65 * 200, 6);
  });

  it("sin cotización cargada el grano no calcula (no se inventan valores)", async () => {
    const { withGrain } = await import("../src/features/rent-simulator/inputOps");
    for (const grain of ["maiz", "girasol"] as const) {
      const out = simulate(withGrain(createDefaultInput(), grain, null));
      expect(out.valid).toBe(false);
      expect(out.issues.some((i) => i.code === "quote_invalid" && i.product === grain)).toBe(true);
    }
  });

  it("los cánones en USD/ha no cambian de grano", async () => {
    const { withGrain } = await import("../src/features/rent-simulator/inputOps");
    const input = updateLine(createDefaultInput(), "monte", { unit: "usd_ha" });
    const next = withGrain(input, "girasol", 500);
    expect(next.lines.find((l) => l.id === "monte")!.product).toBe("soja");
    expect(next.lines.find((l) => l.id === "agricola")!.product).toBe("girasol");
  });

  it("una cotización automática deja constancia de fuente, fecha y moneda", async () => {
    const { applyFeedQuote } = await import("../src/features/rent-simulator/inputOps");
    const next = applyFeedQuote(createDefaultInput(), {
      product: "soja",
      price: 380000,
      currency: "ARS",
      priceUnit: "tonne",
      asOf: "2026-12-01",
      sourceName: "Pizarra de la Cámara Arbitral de Cereales de Rosario",
    });
    const q = next.quotes.soja!;
    expect(q.source).toBe("feed");
    expect(q.currency).toBe("ARS");
    expect(q.asOf).toBe("2026-12-01");
    expect(q.sourceName).toContain("Rosario");
    expect(q.priceByYear).toEqual([380000, 380000, 380000]);
  });

  it("rechaza cotizaciones automáticas incompletas o inválidas", async () => {
    const { applyFeedQuote } = await import("../src/features/rent-simulator/inputOps");
    const base = createDefaultInput();
    const ok = { product: "soja", price: 100, currency: "USD", priceUnit: "tonne", asOf: "2026-12-01", sourceName: "Fuente" } as const;
    expect(applyFeedQuote(base, { ...ok, price: Number.NaN })).toBe(base);
    expect(applyFeedQuote(base, { ...ok, price: 0 })).toBe(base);
    expect(applyFeedQuote(base, { ...ok, asOf: "ayer" })).toBe(base);
    expect(applyFeedQuote(base, { ...ok, sourceName: "  " })).toBe(base);
  });

  it("si la persona edita una cotización automática, pasa a ser carga manual", async () => {
    const { applyFeedQuote } = await import("../src/features/rent-simulator/inputOps");
    const feed = applyFeedQuote(createDefaultInput(), { product: "soja", price: 300, currency: "USD", priceUnit: "tonne", asOf: "2026-12-01", sourceName: "Fuente" });
    const edited = setQuotePrice(feed, "soja", 310);
    expect(edited.quotes.soja!.source).toBe("manual");
    expect(edited.quotes.soja!.sourceName).toBeUndefined();
  });

  it("un enlace compartido no puede declarar una cotización como automática", async () => {
    const { sanitizeInput } = await import("../src/features/rent-simulator/shareState");
    const raw = createDefaultInput();
    raw.quotes.soja = { ...raw.quotes.soja!, source: "feed", sourceName: "Falsa fuente oficial" };
    const clean = sanitizeInput(raw)!;
    expect(clean.quotes.soja!.source).toBe("manual");
    expect(clean.quotes.soja!.sourceName).toBeUndefined();
  });
});
