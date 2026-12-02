import { describe, expect, it } from "vitest";
import { createDefaultInput } from "../src/features/rent-simulator/defaults";
import {
  KG_PER_UNIT,
  simulate,
  toUsd,
  validateInput,
  valueAtYear,
  type SimulatorInput,
} from "../src/features/rent-simulator/engine";

function run(input: SimulatorInput) {
  const out = simulate(input);
  if (!out.valid) throw new Error("se esperaba una simulación válida: " + JSON.stringify(out.issues));
  return out.result;
}

const near = (actual: number | null, expected: number, digits = 6) => {
  expect(actual).not.toBeNull();
  expect(actual as number).toBeCloseTo(expected, digits);
};

describe("equivalencias de unidades", () => {
  it("1 quintal = 100 kg; 1 tonelada = 10 quintales = 1.000 kg", () => {
    expect(KG_PER_UNIT.quintal).toBe(100);
    expect(KG_PER_UNIT.tonne).toBe(1000);
    expect(KG_PER_UNIT.tonne / KG_PER_UNIT.quintal).toBe(10);
  });
});

describe("caso de validación: Fraga, San Luis (soja a USD 356,03/t)", () => {
  const r = run(createDefaultInput());
  const [y1, y2, y3] = r.base.years;

  it("calcula la producción equivalente agrícola de cada año", () => {
    // 670 ha × 3,25 qq/ha = 2.177,5 qq = 217,75 t, etc.
    const agricola = (y: typeof y1) => y.byLine.find((l) => l.lineId === "agricola")!.quantityKg! / 1000;
    near(agricola(y1), 217.75);
    near(agricola(y2), 251.25);
    near(agricola(y3), 284.75);
    near(agricola(y1) + agricola(y2) + agricola(y3), 753.75);
  });

  it("calcula la renta del monte (10 kg/ha anuales sobre 330 ha)", () => {
    const monte = r.base.years.reduce((s, y) => s + y.byLine.find((l) => l.lineId === "monte")!.quantityKg! / 1000, 0);
    near(monte, 9.9);
  });

  it("calcula la renta total equivalente y el ingreso bruto acumulado", () => {
    near(r.base.totals.tonnesEq, 763.65);
    // 763,65 t × USD 356,03 = USD 271.882,31 (la planilla de referencia redondea a ~271.883)
    near(r.base.totals.grossUsd, 271882.3095, 3);
    expect(Math.round(r.base.totals.grossUsd)).toBe(271882);
  });

  it("calcula ROI, ingreso promedio y equivalente mensual", () => {
    near(r.base.totals.roiGrossAccumPct, 7.768066, 4); // 7,77 %
    near(r.base.totals.roiGrossAnnualAvgPct, 2.589355, 4); // 2,59 %
    near(r.base.totals.avgAnnualGrossUsd, 90627.4365, 3); // ~90.627
    near(r.base.totals.monthlyEquivalentGrossUsd, 7552.2864, 3); // ~7.552
  });

  it("sin gastos, la renta neta es igual a la bruta", () => {
    expect(r.hasExpenses).toBe(false);
    expect(r.base.totals.netUsd).toBeCloseTo(r.base.totals.grossUsd, 9);
  });

  it("el valor por hectárea es el precio sobre la superficie total", () => {
    expect(r.capitalUsd).toBe(3_500_000);
    expect(r.valuePerHaUsd).toBe(3500);
  });

  it("reparte el ingreso por actividad", () => {
    const agr = r.byCategory.find((c) => c.category === "agricola")!;
    const mon = r.byCategory.find((c) => c.category === "monte")!;
    expect(agr.sharePct + mon.sharePct).toBeCloseTo(100, 9);
    expect(agr.sharePct).toBeCloseTo((753.75 / 763.65) * 100, 6);
  });
});

describe("conversión de monedas", () => {
  it("convierte pesos a dólares con el tipo de cambio indicado", () => {
    expect(toUsd(356030, "ARS", 1000)).toBeCloseTo(356.03, 9);
    expect(toUsd(356.03, "USD", 1000)).toBe(356.03);
  });

  it("una cotización en pesos da el mismo resultado que su equivalente en USD", () => {
    const usd = run(createDefaultInput());
    const input = createDefaultInput();
    input.fxRate = 1200;
    input.quotes.soja = { ...input.quotes.soja!, currency: "ARS", priceByYear: [356.03 * 1200, 356.03 * 1200, 356.03 * 1200] };
    near(run(input).base.totals.grossUsd, usd.base.totals.grossUsd, 4);
  });

  it("exige tipo de cambio cuando se usa una cotización en pesos", () => {
    const input = createDefaultInput();
    input.quotes.soja = { ...input.quotes.soja!, currency: "ARS" };
    expect(simulate(input).valid).toBe(false);
    expect(validateInput(input).some((i) => i.code === "fx_invalid")).toBe(true);
  });

  it("cotiza por quintal o por kilo con la misma equivalencia", () => {
    const input = createDefaultInput();
    input.quotes.soja = { ...input.quotes.soja!, priceUnit: "quintal", priceByYear: [35.603, 35.603, 35.603] };
    near(run(input).base.totals.grossUsd, 271882.3095, 3);
    input.quotes.soja = { ...input.quotes.soja!, priceUnit: "kg", priceByYear: [0.35603, 0.35603, 0.35603] };
    near(run(input).base.totals.grossUsd, 271882.3095, 3);
  });
});

describe("cotización distinta por año y cánones mixtos", () => {
  it("aplica una cotización diferente a cada año", () => {
    const input = createDefaultInput();
    input.quotes.soja!.priceByYear = [300, 350, 400];
    const r = run(input);
    // año 1: (217,75 + 3,3) t × 300
    near(r.base.years[0].grossUsd, (217.75 + 3.3) * 300, 6);
    near(r.base.years[1].grossUsd, (251.25 + 3.3) * 350, 6);
    near(r.base.years[2].grossUsd, (284.75 + 3.3) * 400, 6);
  });

  it("combina productos distintos y un canon en USD por hectárea dentro del mismo inmueble", () => {
    const input = createDefaultInput();
    input.surface = { total: 1000, agricola: 500, ganadera: 300, monte: 200 };
    input.lines = [
      { id: "a", label: "Agrícola", category: "agricola", hectares: 500, product: "maiz", unit: "quintal", canonByYear: [10, 10, 10] },
      { id: "g", label: "Ganadería", category: "ganadera", hectares: 300, product: "ganado", unit: "kg", canonByYear: [50, 50, 50] },
      { id: "m", label: "Monte", category: "monte", hectares: 200, product: "soja", unit: "usd_ha", canonByYear: [8, 8, 8] },
    ];
    input.quotes = {
      maiz: { currency: "USD", priceUnit: "tonne", priceByYear: [200, 200, 200], source: "manual" },
      ganado: { currency: "USD", priceUnit: "kg", priceByYear: [2, 2, 2], source: "manual" },
    };
    const y1 = run(input).base.years[0];
    // maíz: 500 ha × 10 qq = 5.000 qq = 500 t × 200 = 100.000; ganado: 300 × 50 kg × 2 = 30.000; monte: 200 × 8 = 1.600
    near(y1.byLine[0].grossUsd, 100000);
    near(y1.byLine[1].grossUsd, 30000);
    near(y1.byLine[2].grossUsd, 1600);
    near(y1.grossUsd, 131600);
    // El canon en USD/ha no suma toneladas equivalentes
    near(y1.tonnesEq, 500 + 15);
  });
});

describe("gastos, impuestos y renta neta", () => {
  it("resta gastos fijos y un porcentaje de la renta bruta", () => {
    const input = createDefaultInput();
    input.expenses = { fixedUsdByYear: [1000, 1000, 1000], pctOfGross: 10 };
    const r = run(input);
    const y1 = r.base.years[0];
    near(y1.expensesUsd, 1000 + 0.1 * y1.grossUsd);
    near(y1.netUsd, y1.grossUsd - y1.expensesUsd);
    expect(r.hasExpenses).toBe(true);
    near(r.base.totals.roiNetAccumPct, (r.base.totals.netUsd / 3_500_000) * 100);
  });

  it("suma los gastos de adquisición al capital invertido", () => {
    const input = createDefaultInput();
    input.acquisitionCostsUsd = 100_000;
    const r = run(input);
    expect(r.capitalUsd).toBe(3_600_000);
    near(r.base.totals.roiGrossAccumPct, (r.base.totals.grossUsd / 3_600_000) * 100);
    // el valor por hectárea sigue siendo el precio del inmueble
    expect(r.valuePerHaUsd).toBe(3500);
  });
});

describe("escenarios", () => {
  it("el conservador reduce y el favorable aumenta las cotizaciones", () => {
    const input = createDefaultInput();
    input.scenarios = { conservativeDropPct: 20, favorableRisePct: 10 };
    const [cons, base, fav] = run(input).scenarios;
    near(cons.run.totals.grossUsd, base.run.totals.grossUsd * 0.8, 6);
    near(fav.run.totals.grossUsd, base.run.totals.grossUsd * 1.1, 6);
    expect(cons.key).toBe("conservative");
    expect(fav.key).toBe("favorable");
  });

  it("los cánones en USD/ha no cambian con la cotización", () => {
    const input = createDefaultInput();
    input.lines = [{ id: "u", label: "USD/ha", category: "agricola", hectares: 670, product: "soja", unit: "usd_ha", canonByYear: [100, 100, 100] }];
    input.surface = { total: 1000, agricola: 670, ganadera: 0, monte: 330 };
    const [cons, base, fav] = run(input).scenarios;
    near(cons.run.totals.grossUsd, base.run.totals.grossUsd);
    near(fav.run.totals.grossUsd, base.run.totals.grossUsd);
  });
});

describe("proyección patrimonial", () => {
  it("por defecto la valorización es 0 %: el valor proyectado es el de compra", () => {
    const w = run(createDefaultInput()).wealth;
    expect(w.annualPct).toBe(0);
    near(w.projectedValueUsd, 3_500_000);
    near(w.appreciationUsd, 0);
    near(w.combinedUsd, w.accumulatedNetRentUsd);
  });

  it("valoriza el inmueble de forma compuesta y suma la renta", () => {
    const input = createDefaultInput();
    input.appreciation = { enabled: true, annualPct: 5, horizonYears: 3 };
    const r = run(input);
    const w = r.wealth;
    near(w.projectedValueUsd, 3_500_000 * Math.pow(1.05, 3), 4);
    near(w.combinedUsd, r.base.totals.netUsd + (w.projectedValueUsd - 3_500_000), 4);
    near(w.totalReturnPct, (w.combinedUsd / 3_500_000) * 100, 6);
    expect(w.rentBeyondContract).toBe(false);
    expect(w.series).toHaveLength(3);
  });

  it("avisa cuando el horizonte supera el contrato (la renta posterior no se proyecta)", () => {
    const input = createDefaultInput();
    input.appreciation = { enabled: true, annualPct: 0, horizonYears: 6 };
    const w = run(input).wealth;
    expect(w.rentBeyondContract).toBe(true);
    near(w.accumulatedNetRentUsd, run(createDefaultInput()).base.totals.netUsd);
  });
});

describe("validaciones y bordes", () => {
  it("rechaza superficies arrendadas mayores a la disponible por categoría", () => {
    const input = createDefaultInput();
    input.lines[0].hectares = 700; // agrícola: 670 disponibles
    const out = simulate(input);
    expect(out.valid).toBe(false);
    expect(out.issues.some((i) => i.code === "line_exceeds_category" && i.category === "agricola")).toBe(true);
  });

  it("rechaza que la suma de categorías supere la superficie total", () => {
    const input = createDefaultInput();
    input.surface.monte = 500;
    expect(validateInput(input).some((i) => i.code === "surface_sum_exceeds_total")).toBe(true);
  });

  it("rechaza duraciones fuera de 1 a 10 años o no enteras", () => {
    for (const years of [0, 11, 2.5, Number.NaN]) {
      const input = createDefaultInput();
      input.years = years;
      expect(simulate(input).valid).toBe(false);
    }
  });

  it("rechaza números negativos, vacíos o no finitos", () => {
    const a = createDefaultInput();
    a.acquisitionPriceUsd = -1;
    expect(simulate(a).valid).toBe(false);
    const b = createDefaultInput();
    b.lines[0].canonByYear = [3.25, Number.NaN, 4.25];
    expect(simulate(b).valid).toBe(false);
    const c = createDefaultInput();
    c.quotes.soja!.priceByYear = [0, 0, 0];
    expect(simulate(c).valid).toBe(false);
    const d = createDefaultInput();
    delete d.quotes.soja;
    expect(validateInput(d).some((i) => i.code === "quote_missing")).toBe(true);
  });

  it("con capital cero no divide por cero: los ROI quedan sin definir y avisa", () => {
    const input = createDefaultInput();
    input.acquisitionPriceUsd = 0;
    const out = simulate(input);
    expect(out.valid).toBe(true);
    expect(out.issues.some((i) => i.code === "capital_zero" && i.severity === "warning")).toBe(true);
    const r = run(input);
    expect(r.base.totals.roiGrossAccumPct).toBeNull();
    expect(r.base.totals.roiGrossAnnualAvgPct).toBeNull();
    expect(r.valuePerHaUsd).toBe(0);
    expect(Number.isFinite(r.base.totals.grossUsd)).toBe(true);
  });

  it("sin superficie total no calcula el valor por hectárea", () => {
    const input = createDefaultInput();
    input.surface = { total: 0, agricola: 0, ganadera: 0, monte: 0 };
    input.lines = input.lines.map((l) => ({ ...l, hectares: 0 }));
    const r = run(input);
    expect(r.valuePerHaUsd).toBeNull();
    expect(Number.isFinite(r.base.totals.grossUsd)).toBe(true);
  });

  it("si faltan años en un arreglo se repite el último valor", () => {
    expect(valueAtYear([1, 2], 5)).toBe(2);
    expect(valueAtYear([], 0, 7)).toBe(7);
    const input = createDefaultInput();
    input.years = 5;
    const r = run(input);
    near(r.base.years[4].grossUsd, r.base.years[2].grossUsd); // canon del año 3 repetido
  });

  it("calcula el cobro por período según la periodicidad", () => {
    const input = createDefaultInput();
    input.periodicity = "quarterly";
    const y1 = run(input).base.years[0];
    near(y1.paymentPerPeriodUsd, y1.grossUsd / 4);
  });

  it("calcula la evolución porcentual de la renta", () => {
    const r = run(createDefaultInput());
    expect(r.base.years[0].yoyGrossPct).toBeNull();
    near(r.base.years[1].yoyGrossPct, (r.base.years[1].grossUsd / r.base.years[0].grossUsd - 1) * 100, 6);
    near(r.base.totals.firstToLastGrossPct, (r.base.years[2].grossUsd / r.base.years[0].grossUsd - 1) * 100, 6);
  });
});
