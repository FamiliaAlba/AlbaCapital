/**
 * Motor de cálculo del Simulador de Rentabilidad Rural.
 *
 * Es código puro: no usa React ni el DOM, así puede probarse solo y reutilizarse
 * en fichas, paneles de inversores o presentaciones. Mantiene la precisión
 * completa de punto flotante; redondear es tarea de la presentación.
 *
 * Aclaración metodológica: la "rentabilidad anual promedio" es el ROI acumulado
 * dividido por la cantidad de años. No es una tasa compuesta ni una TIR.
 */

export const MIN_YEARS = 1;
export const MAX_YEARS = 10;
export const MAX_LINES = 12;

export type Product = "soja" | "maiz" | "trigo" | "girasol" | "sorgo" | "ganado";
export const PRODUCTS: readonly Product[] = ["soja", "maiz", "trigo", "girasol", "sorgo", "ganado"];

/** Unidades en las que puede expresarse un canon por hectárea. */
export type Unit = "quintal" | "kg" | "tonne" | "usd_ha";
export type MassUnit = "quintal" | "kg" | "tonne";
export const UNITS: readonly Unit[] = ["quintal", "kg", "tonne", "usd_ha"];
export const MASS_UNITS: readonly MassUnit[] = ["quintal", "kg", "tonne"];

/** Equivalencias: 1 quintal = 100 kg; 1 tonelada = 10 quintales = 1.000 kg. */
export const KG_PER_UNIT: Record<MassUnit, number> = { kg: 1, quintal: 100, tonne: 1000 };

export type Currency = "USD" | "ARS";
export const CURRENCIES: readonly Currency[] = ["USD", "ARS"];

export type Category = "agricola" | "ganadera" | "monte";
export const CATEGORIES: readonly Category[] = ["agricola", "ganadera", "monte"];

export type Periodicity = "annual" | "semiannual" | "quarterly" | "monthly";
export const PERIODICITIES: readonly Periodicity[] = ["annual", "semiannual", "quarterly", "monthly"];
export const PAYMENTS_PER_YEAR: Record<Periodicity, number> = {
  annual: 1,
  semiannual: 2,
  quarterly: 4,
  monthly: 12,
};

/** "feed" = cotización traída automáticamente de una fuente identificada (ver `sourceName` y `asOf`). */
export type QuoteSource = "test" | "manual" | "feed";

export interface LeaseLine {
  id: string;
  label: string;
  category: Category;
  hectares: number;
  product: Product;
  unit: Unit;
  /** Canon por hectárea y por año, en `unit`. Si falta un año se repite el último valor. */
  canonByYear: number[];
}

export interface Quote {
  currency: Currency;
  /** Unidad a la que se refiere el precio (USD/t, ARS/qq, USD/kg...). */
  priceUnit: MassUnit;
  /** Precio por `priceUnit` y por año. Si falta un año se repite el último valor. */
  priceByYear: number[];
  source: QuoteSource;
  /** Nombre de la fuente cuando la cotización es automática (por ejemplo, la cámara y el organismo). */
  sourceName?: string;
  /** Fecha de referencia (AAAA-MM-DD) cargada por el usuario o por la fuente. */
  asOf?: string;
}

export interface SimulatorInput {
  acquisitionPriceUsd: number;
  acquisitionCostsUsd: number;
  surface: { total: number; agricola: number; ganadera: number; monte: number };
  years: number;
  lines: LeaseLine[];
  quotes: Partial<Record<Product, Quote>>;
  /** Pesos por dólar. Solo se exige si alguna cotización usada está en ARS. */
  fxRate: number;
  periodicity: Periodicity;
  expenses: { fixedUsdByYear: number[]; pctOfGross: number };
  scenarios: { conservativeDropPct: number; favorableRisePct: number };
  appreciation: { enabled: boolean; annualPct: number; horizonYears: number };
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

export type IssueCode =
  | "price_invalid"
  | "costs_invalid"
  | "surface_invalid"
  | "surface_sum_exceeds_total"
  | "years_invalid"
  | "no_lines"
  | "line_hectares_invalid"
  | "line_exceeds_category"
  | "leased_exceeds_total"
  | "canon_invalid"
  | "quote_missing"
  | "quote_invalid"
  | "fx_invalid"
  | "expenses_invalid"
  | "scenario_invalid"
  | "appreciation_invalid"
  | "capital_zero";

export interface Issue {
  code: IssueCode;
  severity: "error" | "warning";
  lineId?: string;
  product?: Product;
  category?: Category;
  /** Valor ingresado y límite permitido, para armar el mensaje. */
  value?: number;
  max?: number;
}

const EPS = 1e-9;
const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Valor para el año `index` (base 0); si el arreglo es más corto se repite el último dato. */
export function valueAtYear(values: readonly number[], index: number, fallback = 0): number {
  if (values.length === 0) return fallback;
  return values[Math.min(index, values.length - 1)];
}

/** Pesos por dólar → dólares. Un precio en USD se devuelve igual. */
export function toUsd(amount: number, currency: Currency, fxRate: number): number {
  return currency === "USD" ? amount : amount / fxRate;
}

function usesPhysicalUnit(line: LeaseLine): boolean {
  return line.unit !== "usd_ha";
}

export function validateInput(input: SimulatorInput): Issue[] {
  const issues: Issue[] = [];
  const err = (i: Omit<Issue, "severity">) => issues.push({ ...i, severity: "error" });
  const warn = (i: Omit<Issue, "severity">) => issues.push({ ...i, severity: "warning" });

  if (!isNum(input.acquisitionPriceUsd) || input.acquisitionPriceUsd < 0) err({ code: "price_invalid" });
  if (!isNum(input.acquisitionCostsUsd) || input.acquisitionCostsUsd < 0) err({ code: "costs_invalid" });

  const s = input.surface;
  const surfaceOk = [s.total, s.agricola, s.ganadera, s.monte].every((n) => isNum(n) && n >= 0);
  if (!surfaceOk) err({ code: "surface_invalid" });
  else if (s.agricola + s.ganadera + s.monte > s.total + EPS) {
    err({ code: "surface_sum_exceeds_total", value: s.agricola + s.ganadera + s.monte, max: s.total });
  }

  if (!Number.isInteger(input.years) || input.years < MIN_YEARS || input.years > MAX_YEARS) {
    err({ code: "years_invalid", value: input.years, max: MAX_YEARS });
  }

  if (input.lines.length === 0) err({ code: "no_lines" });

  const leasedByCategory: Record<Category, number> = { agricola: 0, ganadera: 0, monte: 0 };
  let leasedTotal = 0;
  let fxNeeded = false;

  for (const line of input.lines) {
    if (!isNum(line.hectares) || line.hectares < 0) {
      err({ code: "line_hectares_invalid", lineId: line.id, value: line.hectares });
      continue;
    }
    leasedByCategory[line.category] += line.hectares;
    leasedTotal += line.hectares;

    if (line.canonByYear.length === 0 || line.canonByYear.some((c) => !isNum(c) || c < 0)) {
      err({ code: "canon_invalid", lineId: line.id });
    }

    if (usesPhysicalUnit(line)) {
      const quote = input.quotes[line.product];
      const prices = quote?.priceByYear ?? [];
      if (!quote || prices.length === 0) {
        err({ code: "quote_missing", lineId: line.id, product: line.product });
      } else if (prices.some((p) => !isNum(p) || p <= 0)) {
        err({ code: "quote_invalid", lineId: line.id, product: line.product });
      } else if (quote.currency === "ARS") {
        fxNeeded = true;
      }
    }
  }

  if (surfaceOk) {
    for (const category of CATEGORIES) {
      if (leasedByCategory[category] > s[category] + EPS) {
        err({ code: "line_exceeds_category", category, value: leasedByCategory[category], max: s[category] });
      }
    }
    if (leasedTotal > s.total + EPS) err({ code: "leased_exceeds_total", value: leasedTotal, max: s.total });
  }

  if (fxNeeded && !(isNum(input.fxRate) && input.fxRate > 0)) err({ code: "fx_invalid" });

  const e = input.expenses;
  if (
    !isNum(e.pctOfGross) ||
    e.pctOfGross < 0 ||
    e.pctOfGross > 100 ||
    e.fixedUsdByYear.some((x) => !isNum(x) || x < 0)
  ) {
    err({ code: "expenses_invalid" });
  }

  const sc = input.scenarios;
  if (
    !isNum(sc.conservativeDropPct) ||
    sc.conservativeDropPct < 0 ||
    sc.conservativeDropPct > 100 ||
    !isNum(sc.favorableRisePct) ||
    sc.favorableRisePct < 0 ||
    sc.favorableRisePct > 500
  ) {
    err({ code: "scenario_invalid" });
  }

  const a = input.appreciation;
  if (
    !isNum(a.annualPct) ||
    a.annualPct < -50 ||
    a.annualPct > 100 ||
    !Number.isInteger(a.horizonYears) ||
    a.horizonYears < 1 ||
    a.horizonYears > 50
  ) {
    err({ code: "appreciation_invalid" });
  }

  const capital = (input.acquisitionPriceUsd || 0) + (input.acquisitionCostsUsd || 0);
  if (isNum(capital) && capital <= 0) warn({ code: "capital_zero" });

  return issues;
}

// ---------------------------------------------------------------------------
// Resultados
// ---------------------------------------------------------------------------

export interface LineYearResult {
  lineId: string;
  year: number;
  /** Cantidad física equivalente, en kg. Null cuando el canon está en USD/ha. */
  quantityKg: number | null;
  /** Precio aplicado, en USD por kg. Null cuando el canon está en USD/ha. */
  priceUsdPerKg: number | null;
  grossUsd: number;
}

export interface YearResult {
  year: number;
  grossUsd: number;
  expensesUsd: number;
  netUsd: number;
  cumulativeGrossUsd: number;
  cumulativeNetUsd: number;
  /** Producción física equivalente del año, en toneladas (sin los cánones en USD/ha). */
  tonnesEq: number;
  /** Cobro por período según la periodicidad elegida (renta bruta del año / períodos). */
  paymentPerPeriodUsd: number;
  roiGrossPct: number | null;
  roiNetPct: number | null;
  /** Variación de la renta bruta contra el año anterior. Null en el primer año. */
  yoyGrossPct: number | null;
  byLine: LineYearResult[];
}

export interface Totals {
  grossUsd: number;
  expensesUsd: number;
  netUsd: number;
  tonnesEq: number;
  avgAnnualGrossUsd: number;
  avgAnnualNetUsd: number;
  /** Referencia matemática (promedio anual / 12); no es necesariamente la periodicidad de cobro. */
  monthlyEquivalentGrossUsd: number;
  roiGrossAccumPct: number | null;
  roiNetAccumPct: number | null;
  /** ROI acumulado / años. No es una tasa compuesta ni una TIR. */
  roiGrossAnnualAvgPct: number | null;
  roiNetAnnualAvgPct: number | null;
  /** Variación de la renta bruta entre el primer y el último año. */
  firstToLastGrossPct: number | null;
}

export interface ShareItem {
  key: string;
  label?: string;
  category?: Category;
  grossUsd: number;
  sharePct: number;
}

export interface SurfaceComposition {
  total: number;
  agricola: number;
  ganadera: number;
  monte: number;
  /** Superficie sin destino informado (total menos las tres categorías). */
  other: number;
  leased: Record<Category, number>;
  leasedTotal: number;
}

export interface ModelRun {
  years: YearResult[];
  totals: Totals;
}

export interface ScenarioResult {
  key: "conservative" | "base" | "favorable";
  /** Factor aplicado a las cotizaciones (0,85 = baja del 15 %). */
  priceFactor: number;
  run: ModelRun;
}

export interface WealthYear {
  year: number;
  propertyValueUsd: number;
  cumulativeNetRentUsd: number;
  combinedUsd: number;
}

export interface WealthProjection {
  enabled: boolean;
  initialValueUsd: number;
  annualPct: number;
  horizonYears: number;
  projectedValueUsd: number;
  appreciationUsd: number;
  /** Renta neta cobrada durante el horizonte, dentro del plazo del contrato simulado. */
  accumulatedNetRentUsd: number;
  /** True si el horizonte supera el contrato: la renta posterior no se proyecta. */
  rentBeyondContract: boolean;
  combinedUsd: number;
  /** Resultado combinado sobre el capital invertido. No es una TIR. */
  totalReturnPct: number | null;
  series: WealthYear[];
}

export interface SimulationResult {
  capitalUsd: number;
  valuePerHaUsd: number | null;
  /** Corrida con las cotizaciones indicadas (escenario base). */
  base: ModelRun;
  scenarios: ScenarioResult[];
  byLine: ShareItem[];
  byCategory: ShareItem[];
  surface: SurfaceComposition;
  wealth: WealthProjection;
  hasExpenses: boolean;
}

export type SimulationOutcome =
  | { valid: true; issues: Issue[]; result: SimulationResult }
  | { valid: false; issues: Issue[]; result: null };

const pct = (num: number, den: number): number | null => (den > 0 ? (num / den) * 100 : null);

function runModel(input: SimulatorInput, priceFactor: number): ModelRun {
  const capital = input.acquisitionPriceUsd + input.acquisitionCostsUsd;
  const years: YearResult[] = [];
  let cumGross = 0;
  let cumNet = 0;
  let prevGross: number | null = null;
  const perYear = PAYMENTS_PER_YEAR[input.periodicity];

  for (let y = 0; y < input.years; y++) {
    const byLine: LineYearResult[] = [];
    let gross = 0;
    let kg = 0;

    for (const line of input.lines) {
      const canon = valueAtYear(line.canonByYear, y);
      if (line.unit === "usd_ha") {
        const g = line.hectares * canon;
        gross += g;
        byLine.push({ lineId: line.id, year: y + 1, quantityKg: null, priceUsdPerKg: null, grossUsd: g });
        continue;
      }
      const quote = input.quotes[line.product] as Quote;
      const price = valueAtYear(quote.priceByYear, y) * priceFactor;
      const usdPerKg = toUsd(price, quote.currency, input.fxRate) / KG_PER_UNIT[quote.priceUnit];
      const quantityKg = line.hectares * canon * KG_PER_UNIT[line.unit];
      const g = quantityKg * usdPerKg;
      gross += g;
      kg += quantityKg;
      byLine.push({ lineId: line.id, year: y + 1, quantityKg, priceUsdPerKg: usdPerKg, grossUsd: g });
    }

    const expenses = valueAtYear(input.expenses.fixedUsdByYear, y) + (input.expenses.pctOfGross / 100) * gross;
    const net = gross - expenses;
    cumGross += gross;
    cumNet += net;

    years.push({
      year: y + 1,
      grossUsd: gross,
      expensesUsd: expenses,
      netUsd: net,
      cumulativeGrossUsd: cumGross,
      cumulativeNetUsd: cumNet,
      tonnesEq: kg / 1000,
      paymentPerPeriodUsd: gross / perYear,
      roiGrossPct: pct(gross, capital),
      roiNetPct: pct(net, capital),
      yoyGrossPct: prevGross !== null && prevGross > 0 ? (gross / prevGross - 1) * 100 : null,
      byLine,
    });
    prevGross = gross;
  }

  const n = input.years;
  const grossTotal = cumGross;
  const netTotal = cumNet;
  const first = years[0]?.grossUsd ?? 0;
  const last = years[years.length - 1]?.grossUsd ?? 0;
  const roiGross = pct(grossTotal, capital);
  const roiNet = pct(netTotal, capital);

  return {
    years,
    totals: {
      grossUsd: grossTotal,
      expensesUsd: grossTotal - netTotal,
      netUsd: netTotal,
      tonnesEq: years.reduce((s, r) => s + r.tonnesEq, 0),
      avgAnnualGrossUsd: grossTotal / n,
      avgAnnualNetUsd: netTotal / n,
      monthlyEquivalentGrossUsd: grossTotal / n / 12,
      roiGrossAccumPct: roiGross,
      roiNetAccumPct: roiNet,
      roiGrossAnnualAvgPct: roiGross === null ? null : roiGross / n,
      roiNetAnnualAvgPct: roiNet === null ? null : roiNet / n,
      firstToLastGrossPct: first > 0 ? (last / first - 1) * 100 : null,
    },
  };
}

function buildShares(input: SimulatorInput, base: ModelRun): { byLine: ShareItem[]; byCategory: ShareItem[] } {
  const total = base.totals.grossUsd;
  const lineTotals = new Map<string, number>();
  for (const y of base.years) for (const l of y.byLine) lineTotals.set(l.lineId, (lineTotals.get(l.lineId) ?? 0) + l.grossUsd);

  const byLine: ShareItem[] = input.lines.map((line) => {
    const g = lineTotals.get(line.id) ?? 0;
    return { key: line.id, label: line.label, category: line.category, grossUsd: g, sharePct: total > 0 ? (g / total) * 100 : 0 };
  });

  const byCategory: ShareItem[] = CATEGORIES.map((category) => {
    const g = byLine.filter((l) => l.category === category).reduce((s, l) => s + l.grossUsd, 0);
    return { key: category, category, grossUsd: g, sharePct: total > 0 ? (g / total) * 100 : 0 };
  }).filter((c) => c.grossUsd > 0);

  return { byLine, byCategory };
}

function buildSurface(input: SimulatorInput): SurfaceComposition {
  const s = input.surface;
  const leased: Record<Category, number> = { agricola: 0, ganadera: 0, monte: 0 };
  for (const line of input.lines) leased[line.category] += line.hectares;
  return {
    total: s.total,
    agricola: s.agricola,
    ganadera: s.ganadera,
    monte: s.monte,
    other: Math.max(0, s.total - s.agricola - s.ganadera - s.monte),
    leased,
    leasedTotal: leased.agricola + leased.ganadera + leased.monte,
  };
}

function buildWealth(input: SimulatorInput, base: ModelRun, capital: number): WealthProjection {
  const a = input.appreciation;
  const horizon = a.horizonYears;
  const initial = input.acquisitionPriceUsd;
  const growth = 1 + a.annualPct / 100;
  const projected = initial * Math.pow(growth, horizon);

  const series: WealthYear[] = [];
  for (let y = 1; y <= horizon; y++) {
    const rentYears = Math.min(y, base.years.length);
    const cumulativeNetRentUsd = base.years[rentYears - 1]?.cumulativeNetUsd ?? 0;
    const propertyValueUsd = initial * Math.pow(growth, y);
    series.push({
      year: y,
      propertyValueUsd,
      cumulativeNetRentUsd,
      combinedUsd: cumulativeNetRentUsd + (propertyValueUsd - initial),
    });
  }

  const rentYears = Math.min(horizon, base.years.length);
  const accumulatedNetRentUsd = base.years[rentYears - 1]?.cumulativeNetUsd ?? 0;
  const appreciationUsd = projected - initial;
  const combinedUsd = accumulatedNetRentUsd + appreciationUsd;

  return {
    enabled: a.enabled,
    initialValueUsd: initial,
    annualPct: a.annualPct,
    horizonYears: horizon,
    projectedValueUsd: projected,
    appreciationUsd,
    accumulatedNetRentUsd,
    rentBeyondContract: horizon > base.years.length,
    combinedUsd,
    totalReturnPct: capital > 0 ? (combinedUsd / capital) * 100 : null,
    series,
  };
}

/** Calcula todo el simulador. Si hay errores de validación no devuelve cifras. */
export function simulate(input: SimulatorInput): SimulationOutcome {
  const issues = validateInput(input);
  if (issues.some((i) => i.severity === "error")) return { valid: false, issues, result: null };

  const capital = input.acquisitionPriceUsd + input.acquisitionCostsUsd;
  const base = runModel(input, 1);
  const factors: [ScenarioResult["key"], number][] = [
    ["conservative", 1 - input.scenarios.conservativeDropPct / 100],
    ["base", 1],
    ["favorable", 1 + input.scenarios.favorableRisePct / 100],
  ];
  const scenarios: ScenarioResult[] = factors.map(([key, priceFactor]) => ({
    key,
    priceFactor,
    run: key === "base" ? base : runModel(input, priceFactor),
  }));

  const totalHa = input.surface.total;
  const { byLine, byCategory } = buildShares(input, base);

  return {
    valid: true,
    issues,
    result: {
      capitalUsd: capital,
      valuePerHaUsd: totalHa > 0 ? input.acquisitionPriceUsd / totalHa : null,
      base,
      scenarios,
      byLine,
      byCategory,
      surface: buildSurface(input),
      wealth: buildWealth(input, base, capital),
      hasExpenses: base.totals.expensesUsd > 0,
    },
  };
}
