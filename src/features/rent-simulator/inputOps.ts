/**
 * Operaciones puras sobre los datos del simulador (sin React). Cada una devuelve una copia nueva;
 * la interfaz solo llama a estas funciones, así los cambios de estructura (años, líneas,
 * cotizaciones) se prueban sin renderizar nada.
 */

import {
  MAX_LINES,
  MAX_YEARS,
  MIN_YEARS,
  type LeaseLine,
  type Product,
  type Quote,
  type SimulatorInput,
} from "./engine";

/** Ajusta el largo de una serie anual: recorta o repite el último valor. */
export function resizeSeries(values: readonly number[], n: number, fallback = 0): number[] {
  const out = values.slice(0, n);
  const last = out.length > 0 ? out[out.length - 1] : fallback;
  while (out.length < n) out.push(last);
  return out;
}

function mapQuotes(quotes: SimulatorInput["quotes"], fn: (q: Quote) => Quote): SimulatorInput["quotes"] {
  const out: SimulatorInput["quotes"] = {};
  for (const [k, q] of Object.entries(quotes)) if (q) out[k as Product] = fn(q);
  return out;
}

export function setYears(input: SimulatorInput, years: number): SimulatorInput {
  if (!Number.isFinite(years)) return input;
  const n = Math.min(MAX_YEARS, Math.max(MIN_YEARS, Math.round(years)));
  if (n === input.years) return input;
  // si el horizonte patrimonial estaba atado al contrato, lo acompaña
  const linkedHorizon = input.appreciation.horizonYears === input.years;
  return {
    ...input,
    years: n,
    lines: input.lines.map((l) => ({ ...l, canonByYear: resizeSeries(l.canonByYear, n) })),
    quotes: mapQuotes(input.quotes, (q) => ({ ...q, priceByYear: resizeSeries(q.priceByYear, n) })),
    expenses: { ...input.expenses, fixedUsdByYear: resizeSeries(input.expenses.fixedUsdByYear, n) },
    appreciation: { ...input.appreciation, horizonYears: linkedHorizon ? n : input.appreciation.horizonYears },
  };
}

/** Productos cuya cotización interviene en el cálculo (los cánones en USD/ha no la usan). */
export function usedProducts(input: SimulatorInput): Product[] {
  const seen: Product[] = [];
  for (const l of input.lines) if (l.unit !== "usd_ha" && !seen.includes(l.product)) seen.push(l.product);
  return seen;
}

/** Crea una cotización vacía (precio 0, que la validación señala) si el producto aún no tiene una. */
export function ensureQuote(input: SimulatorInput, product: Product): SimulatorInput {
  if (input.quotes[product]) return input;
  const quote: Quote = {
    currency: "USD",
    priceUnit: product === "ganado" ? "kg" : "tonne",
    priceByYear: Array.from({ length: input.years }, () => 0),
    source: "manual",
  };
  return { ...input, quotes: { ...input.quotes, [product]: quote } };
}

export function updateLine(input: SimulatorInput, id: string, patch: Partial<Omit<LeaseLine, "id">>): SimulatorInput {
  let next: SimulatorInput = { ...input, lines: input.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
  const line = next.lines.find((l) => l.id === id);
  if (line && line.unit !== "usd_ha") next = ensureQuote(next, line.product);
  return next;
}

export function setCanonYear(input: SimulatorInput, id: string, yearIndex: number, value: number): SimulatorInput {
  return {
    ...input,
    lines: input.lines.map((l) => {
      if (l.id !== id) return l;
      const canon = resizeSeries(l.canonByYear, input.years);
      canon[yearIndex] = value;
      return { ...l, canonByYear: canon };
    }),
  };
}

export function setCanonAllYears(input: SimulatorInput, id: string, value: number): SimulatorInput {
  return {
    ...input,
    lines: input.lines.map((l) => (l.id === id ? { ...l, canonByYear: Array.from({ length: input.years }, () => value) } : l)),
  };
}

function nextLineId(input: SimulatorInput): string {
  const taken = new Set(input.lines.map((l) => l.id));
  let n = input.lines.length + 1;
  while (taken.has(`l${n}`)) n++;
  return `l${n}`;
}

export function addLine(input: SimulatorInput): SimulatorInput {
  if (input.lines.length >= MAX_LINES) return input;
  const line: LeaseLine = {
    id: nextLineId(input),
    label: "",
    category: "agricola",
    hectares: 0,
    product: "soja",
    unit: "quintal",
    canonByYear: Array.from({ length: input.years }, () => 0),
  };
  return ensureQuote({ ...input, lines: [...input.lines, line] }, line.product);
}

export function removeLine(input: SimulatorInput, id: string): SimulatorInput {
  return { ...input, lines: input.lines.filter((l) => l.id !== id) };
}

export function setQuoteField(input: SimulatorInput, product: Product, patch: Partial<Omit<Quote, "priceByYear">>): SimulatorInput {
  const base = ensureQuote(input, product);
  const q = base.quotes[product] as Quote;
  return { ...base, quotes: { ...base.quotes, [product]: { ...q, ...patch, source: "manual", sourceName: undefined } } };
}

/** Sin `yearIndex` aplica el mismo precio a todos los años. */
export function setQuotePrice(input: SimulatorInput, product: Product, price: number, yearIndex?: number): SimulatorInput {
  const base = ensureQuote(input, product);
  const q = base.quotes[product] as Quote;
  let prices: number[];
  if (yearIndex === undefined) {
    prices = Array.from({ length: base.years }, () => price);
  } else {
    prices = resizeSeries(q.priceByYear, base.years);
    prices[yearIndex] = price;
  }
  return { ...base, quotes: { ...base.quotes, [product]: { ...q, priceByYear: prices, source: "manual", sourceName: undefined } } };
}

export function setExpensesFixed(input: SimulatorInput, value: number): SimulatorInput {
  return { ...input, expenses: { ...input.expenses, fixedUsdByYear: Array.from({ length: input.years }, () => value) } };
}

/** Desde la tarjeta compacta: cambia solo la cotización de soja del caso base. */
export function withSoyPrice(input: SimulatorInput, price: number): SimulatorInput {
  return setQuotePrice(input, "soja", price);
}

export function withAcquisition(input: SimulatorInput, usd: number): SimulatorInput {
  return { ...input, acquisitionPriceUsd: usd };
}

/** Pasa todos los arrendamientos en especie al grano indicado y fija su cotización (null = todavía sin cargar). */
export function withGrain(input: SimulatorInput, grain: Product, price: number | null): SimulatorInput {
  const switched: SimulatorInput = {
    ...input,
    lines: input.lines.map((l) => (l.unit === "usd_ha" ? l : { ...l, product: grain })),
  };
  return setQuotePrice(ensureQuote(switched, grain), grain, price ?? 0);
}

/** Cotización recibida de una fuente automática. Debe traer su fuente, su fecha y su moneda. */
export interface FeedQuote {
  product: Product;
  price: number;
  currency: "USD" | "ARS";
  priceUnit: "tonne" | "quintal" | "kg";
  /** Fecha de la cotización (AAAA-MM-DD). */
  asOf: string;
  sourceName: string;
}

/** Aplica una cotización automática a todos los años, dejando constancia de su origen. Rechaza datos incompletos. */
export function applyFeedQuote(input: SimulatorInput, q: FeedQuote): SimulatorInput {
  const valid =
    Number.isFinite(q.price) && q.price > 0 && /^\d{4}-\d{2}-\d{2}$/.test(q.asOf) && q.sourceName.trim().length > 0;
  if (!valid) return input;
  const base = ensureQuote(input, q.product);
  const prices = Array.from({ length: base.years }, () => q.price);
  return {
    ...base,
    quotes: {
      ...base.quotes,
      [q.product]: { currency: q.currency, priceUnit: q.priceUnit, priceByYear: prices, source: "feed", sourceName: q.sourceName.trim().slice(0, 80), asOf: q.asOf },
    },
  };
}
