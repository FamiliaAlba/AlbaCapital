/**
 * Enlaces para compartir una simulación.
 *
 * El enlace solo contiene los parámetros numéricos de la simulación (superficies, cánones,
 * cotizaciones, etc.). No incluye datos personales ni de cuenta. Al abrirlo, todo lo recibido
 * se sanea y se acota: un enlace manipulado no puede inyectar texto ni cifras fuera de rango.
 */

import { createDefaultInput } from "./defaults";
import {
  CATEGORIES,
  CURRENCIES,
  MASS_UNITS,
  MAX_LINES,
  MAX_YEARS,
  PERIODICITIES,
  PRODUCTS,
  UNITS,
  type Category,
  type Currency,
  type LeaseLine,
  type MassUnit,
  type Periodicity,
  type Product,
  type Quote,
  type QuoteSource,
  type SimulatorInput,
  type Unit,
} from "./engine";

export const SHARE_PARAM = "sim";
const VERSION = 1;
const MAX_CODE_LENGTH = 6000;

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function text(v: unknown, fallback: string, max = 40): string {
  if (typeof v !== "string") return fallback;
  // eslint-disable-next-line no-control-regex
  const clean = v.replace(/[\u0000-\u001F\u007F<>]/g, "").trim().slice(0, max);
  return clean || fallback;
}

function series(v: unknown, years: number, min: number, max: number, fallback: number): number[] {
  const arr = Array.isArray(v) ? v.slice(0, MAX_YEARS) : [];
  const out = arr.map((x) => num(x, fallback, min, max));
  if (out.length === 0) out.push(fallback);
  while (out.length < years) out.push(out[out.length - 1]);
  return out;
}

function safeId(v: unknown, fallback: string): string {
  return typeof v === "string" && /^[a-z0-9_-]{1,24}$/i.test(v) ? v : fallback;
}

function isoDate(v: unknown): string | undefined {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

/** Convierte cualquier dato recibido en una entrada acotada y con tipos correctos. */
export function sanitizeInput(raw: unknown): SimulatorInput | null {
  if (!isObj(raw)) return null;
  const base = createDefaultInput();
  const years = Math.round(num(raw.years, base.years, 1, MAX_YEARS));

  const surfaceRaw = isObj(raw.surface) ? raw.surface : {};
  const surface = {
    total: num(surfaceRaw.total, base.surface.total, 0, 1e7),
    agricola: num(surfaceRaw.agricola, base.surface.agricola, 0, 1e7),
    ganadera: num(surfaceRaw.ganadera, base.surface.ganadera, 0, 1e7),
    monte: num(surfaceRaw.monte, base.surface.monte, 0, 1e7),
  };

  const linesRaw = Array.isArray(raw.lines) ? raw.lines.slice(0, MAX_LINES) : [];
  const lines: LeaseLine[] = linesRaw.filter(isObj).map((l, i) => ({
    id: safeId(l.id, `l${i + 1}`),
    label: text(l.label, ""),
    category: pick<Category>(l.category, CATEGORIES, "agricola"),
    hectares: num(l.hectares, 0, 0, 1e7),
    product: pick<Product>(l.product, PRODUCTS, "soja"),
    unit: pick<Unit>(l.unit, UNITS, "quintal"),
    canonByYear: series(l.canonByYear, years, 0, 1e9, 0),
  }));
  if (lines.length === 0) return null;
  // ids repetidos romperían las claves de la interfaz y el reparto por línea
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    if (seen.has(l.id)) l.id = `${l.id.slice(0, 20)}-${i}`;
    seen.add(l.id);
  });

  const quotesRaw = isObj(raw.quotes) ? raw.quotes : {};
  const quotes: Partial<Record<Product, Quote>> = {};
  for (const product of PRODUCTS) {
    const q = quotesRaw[product];
    if (!isObj(q)) continue;
    quotes[product] = {
      currency: pick<Currency>(q.currency, CURRENCIES, "USD"),
      priceUnit: pick<MassUnit>(q.priceUnit, MASS_UNITS, "tonne"),
      priceByYear: series(q.priceByYear, years, 0, 1e12, 0),
      source: pick<QuoteSource>(q.source, ["test", "manual"], "manual"),
      asOf: isoDate(q.asOf),
    };
  }

  const exp = isObj(raw.expenses) ? raw.expenses : {};
  const sc = isObj(raw.scenarios) ? raw.scenarios : {};
  const ap = isObj(raw.appreciation) ? raw.appreciation : {};

  return {
    acquisitionPriceUsd: num(raw.acquisitionPriceUsd, base.acquisitionPriceUsd, 0, 1e12),
    acquisitionCostsUsd: num(raw.acquisitionCostsUsd, 0, 0, 1e12),
    surface,
    years,
    lines,
    quotes,
    fxRate: num(raw.fxRate, 0, 0, 1e9),
    periodicity: pick<Periodicity>(raw.periodicity, PERIODICITIES, "annual"),
    expenses: {
      fixedUsdByYear: series(exp.fixedUsdByYear, years, 0, 1e12, 0),
      pctOfGross: num(exp.pctOfGross, 0, 0, 100),
    },
    scenarios: {
      conservativeDropPct: num(sc.conservativeDropPct, base.scenarios.conservativeDropPct, 0, 100),
      favorableRisePct: num(sc.favorableRisePct, base.scenarios.favorableRisePct, 0, 500),
    },
    appreciation: {
      enabled: ap.enabled === true,
      annualPct: num(ap.annualPct, 0, -50, 100),
      horizonYears: Math.round(num(ap.horizonYears, years, 1, 50)),
    },
  };
}

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeInput(input: SimulatorInput): string {
  return toBase64Url(JSON.stringify({ v: VERSION, i: input }));
}

/** Devuelve la simulación recibida o null si el código está dañado, es de otra versión o es demasiado grande. */
export function decodeInput(code: string | null | undefined): SimulatorInput | null {
  if (!code || code.length > MAX_CODE_LENGTH || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const parsed: unknown = JSON.parse(fromBase64Url(code));
    if (!isObj(parsed) || parsed.v !== VERSION) return null;
    return sanitizeInput(parsed.i);
  } catch {
    return null;
  }
}

/** Arma el enlace sobre la dirección actual, sin arrastrar otros parámetros ni fragmentos. */
export function buildShareUrl(input: SimulatorInput, pageUrl: string): string {
  const url = new URL(pageUrl);
  url.search = "";
  url.hash = "simulador";
  url.searchParams.set(SHARE_PARAM, encodeInput(input));
  return url.toString();
}

export function readSharedInput(search: string): SimulatorInput | null {
  return decodeInput(new URLSearchParams(search).get(SHARE_PARAM));
}
