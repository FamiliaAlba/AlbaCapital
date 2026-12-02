import type { SimulatorInput } from "./engine";

/**
 * Caso de validación funcional: inmueble de Fraga, San Luis.
 * La cotización es un dato de prueba editable, no una cotización de producción.
 */
export const TEST_SOY_PRICE_USD_PER_TONNE = 356.03;
export const TEST_ACQUISITION_USD = 3_500_000;

/** Rango del control deslizante de la cotización de soja (USD por tonelada). */
export const SOY_SLIDER = { min: 250, max: 500, step: 0.5 } as const;

export function createDefaultInput(): SimulatorInput {
  const years = 3;
  return {
    acquisitionPriceUsd: TEST_ACQUISITION_USD,
    acquisitionCostsUsd: 0,
    surface: { total: 1000, agricola: 670, ganadera: 0, monte: 330 },
    years,
    lines: [
      {
        id: "agricola",
        label: "",
        category: "agricola",
        hectares: 670,
        product: "soja",
        unit: "quintal",
        canonByYear: [3.25, 3.75, 4.25],
      },
      {
        id: "monte",
        label: "",
        category: "monte",
        hectares: 330,
        product: "soja",
        unit: "kg",
        canonByYear: [10, 10, 10],
      },
    ],
    quotes: {
      soja: {
        currency: "USD",
        priceUnit: "tonne",
        priceByYear: Array.from({ length: years }, () => TEST_SOY_PRICE_USD_PER_TONNE),
        source: "test",
      },
    },
    // Sin tipo de cambio por defecto: solo se exige si se carga una cotización en pesos.
    fxRate: 0,
    periodicity: "annual",
    expenses: { fixedUsdByYear: Array.from({ length: years }, () => 0), pctOfGross: 0 },
    // Variaciones iniciales de los escenarios; el usuario puede cambiarlas.
    scenarios: { conservativeDropPct: 15, favorableRisePct: 15 },
    appreciation: { enabled: false, annualPct: 0, horizonYears: years },
  };
}
