/**
 * Une los avisos de validación del motor con la interfaz: qué campos marcar y qué texto mostrar.
 * Código puro (sin React) para poder probarlo.
 */

import { fill, type Copy } from "./copy";
import type { Issue, Product, SimulatorInput } from "./engine";
import { fmtNum, type SimLocale } from "./format";

export interface Flags {
  price: boolean;
  costs: boolean;
  surface: boolean;
  years: boolean;
  fx: boolean;
  expenses: boolean;
  scenario: boolean;
  appreciation: boolean;
  hectares: Set<string>;
  canon: Set<string>;
  quotes: Set<Product>;
}

export function flagIssues(issues: Issue[], input: SimulatorInput): Flags {
  const f: Flags = {
    price: false,
    costs: false,
    surface: false,
    years: false,
    fx: false,
    expenses: false,
    scenario: false,
    appreciation: false,
    hectares: new Set(),
    canon: new Set(),
    quotes: new Set(),
  };
  for (const i of issues) {
    if (i.severity !== "error") continue;
    switch (i.code) {
      case "price_invalid":
        f.price = true;
        break;
      case "costs_invalid":
        f.costs = true;
        break;
      case "surface_invalid":
      case "surface_sum_exceeds_total":
        f.surface = true;
        break;
      case "years_invalid":
        f.years = true;
        break;
      case "fx_invalid":
        f.fx = true;
        break;
      case "expenses_invalid":
        f.expenses = true;
        break;
      case "scenario_invalid":
        f.scenario = true;
        break;
      case "appreciation_invalid":
        f.appreciation = true;
        break;
      case "line_hectares_invalid":
        if (i.lineId) f.hectares.add(i.lineId);
        break;
      case "line_exceeds_category":
        input.lines.filter((l) => l.category === i.category).forEach((l) => f.hectares.add(l.id));
        break;
      case "leased_exceeds_total":
        input.lines.forEach((l) => f.hectares.add(l.id));
        break;
      case "canon_invalid":
        if (i.lineId) f.canon.add(i.lineId);
        break;
      case "quote_missing":
      case "quote_invalid":
        if (i.product) f.quotes.add(i.product);
        break;
      default:
        break;
    }
  }
  return f;
}

/** Texto del aviso en el idioma activo, con las cifras y nombres ya formateados. */
export function issueMessage(issue: Issue, c: Copy, locale: SimLocale): string {
  return fill(c.issues[issue.code], {
    value: issue.value === undefined ? "" : fmtNum(issue.value, locale, 1, 0),
    max: issue.max === undefined ? "" : fmtNum(issue.max, locale, 1, 0),
    category: issue.category ? c.categories[issue.category].toLowerCase() : "",
    product: issue.product ? c.products[issue.product].toLowerCase() : "",
  });
}

/** Elimina avisos repetidos (por ejemplo, el mismo mensaje para varias líneas). */
export function uniqueMessages(issues: Issue[], c: Copy, locale: SimLocale, severity: Issue["severity"]): string[] {
  return Array.from(new Set(issues.filter((i) => i.severity === severity).map((i) => issueMessage(i, c, locale))));
}
