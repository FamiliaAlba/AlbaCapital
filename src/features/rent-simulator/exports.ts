/**
 * Exportaciones del simulador: CSV e informe imprimible (PDF / síntesis ejecutiva).
 * Funciones puras que devuelven texto; el navegador solo se usa en `print.ts`.
 */

import { COPY, fill, type Copy } from "./copy";
import { CATEGORIES, type Category, type SimulationResult, type SimulatorInput } from "./engine";
import { fmtDate, fmtIsoDate, fmtNum, fmtPct, fmtTonnes, fmtUsd, localIsoDate, type SimLocale } from "./format";
import { lineName } from "./names";

const DASH = "—";

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Evita que Excel interprete como fórmula un texto cargado por el usuario. */
function csvText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvCell(value: string | number | null | undefined, locale: SimLocale, delimiter: string, numberDigits = 2): string {
  if (value === null || value === undefined) return "";
  let s: string;
  if (typeof value === "number") {
    s = Number.isFinite(value)
      ? new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: numberDigits, maximumFractionDigits: numberDigits }).format(value)
      : "";
  } else {
    s = csvText(value);
  }
  return /["\n\r]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV listo para Excel: BOM UTF-8, `;` como separador en es-AR y pt-BR, `,` en en-US. */
export function buildCsv(input: SimulatorInput, r: SimulationResult, locale: SimLocale, now: Date): string {
  const c = COPY[locale];
  const d = locale === "en-US" ? "," : ";";
  const row = (...cells: (string | number | null | undefined)[]) => cells.map((x) => csvCell(x, locale, d)).join(d);
  const t = r.base.totals;
  const lines: string[] = [];

  lines.push(row(c.title));
  lines.push(row(c.csv.date, fmtDate(now, locale)));
  lines.push("");
  lines.push(row(c.csv.summary));
  lines.push(row(c.csv.concept, c.csv.value));
  lines.push(row(c.dash.capital + " (USD)", r.capitalUsd));
  lines.push(row(c.dash.valuePerHa + " (USD)", r.valuePerHaUsd));
  lines.push(row(c.table.gross + " (USD)", t.grossUsd));
  lines.push(row(c.table.expenses + " (USD)", t.expensesUsd));
  lines.push(row(c.table.net + " (USD)", t.netUsd));
  lines.push(row(c.dash.grossAnnual + " (USD)", t.avgAnnualGrossUsd));
  lines.push(row(c.dash.monthly + " (USD)", t.monthlyEquivalentGrossUsd));
  lines.push(row(c.dash.roiAccum + " (%)", t.roiGrossAccumPct));
  lines.push(row(c.dash.roiAvg + " (%)", t.roiGrossAnnualAvgPct));
  lines.push("");
  lines.push(row(c.csv.detail));
  lines.push(
    row(
      c.table.year,
      c.table.production,
      c.table.gross + " (USD)",
      c.table.expenses + " (USD)",
      c.table.net + " (USD)",
      c.table.perPeriod + " (USD)",
      c.table.roi + " (%)",
      c.table.change + " (%)",
    ),
  );
  for (const y of r.base.years) {
    lines.push(row(y.year, y.tonnesEq, y.grossUsd, y.expensesUsd, y.netUsd, y.paymentPerPeriodUsd, y.roiGrossPct, y.yoyGrossPct));
  }
  lines.push(row(c.table.total, t.tonnesEq, t.grossUsd, t.expensesUsd, t.netUsd, null, t.roiGrossAccumPct, t.firstToLastGrossPct));
  lines.push("");
  lines.push(row(c.csv.scenarioHeader));
  lines.push(row(c.dash.scenario, c.dash.priceChange + " (%)", c.table.gross + " (USD)", c.table.net + " (USD)", c.dash.roiAccum + " (%)", c.dash.roiAvg + " (%)"));
  for (const s of r.scenarios) {
    lines.push(
      row(c.scenarioNames[s.key], (s.priceFactor - 1) * 100, s.run.totals.grossUsd, s.run.totals.netUsd, s.run.totals.roiGrossAccumPct, s.run.totals.roiGrossAnnualAvgPct),
    );
  }
  lines.push("");
  lines.push(row(c.charts.distribution));
  lines.push(row(c.fields.lineLabel, c.table.gross + " (USD)", "%"));
  r.byLine.forEach((l, i) => lines.push(row(lineName(input, i, c), l.grossUsd, l.sharePct)));
  lines.push("");
  lines.push(row(c.notes.general));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------
// Informe imprimible
// ---------------------------------------------------------------------------

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const esc = escapeHtml;

const INK = "#111111";
const MID = "#6b6b6b";
const SOFT = "#b9b9b9";
const GREEN = "#2e7d32";

/** Tope "redondo" del eje, apenas por encima del dato (1; 1,2; 1,5; 2; 2,5; 3; 4; 5; 6; 8; 10 × potencia de diez). */
const niceMax = (v: number): number => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => n <= x) ?? 10;
  return step * p;
};

function barsSvg(labels: string[], values: number[], locale: SimLocale, aria: string): string {
  const w = 520;
  const h = 170;
  const left = 8;
  const bottom = 22;
  const top = 18;
  const max = niceMax(Math.max(...values, 0));
  const slot = (w - left * 2) / values.length;
  const bw = Math.min(46, slot * 0.6);
  const bars = values
    .map((v, i) => {
      const bh = ((h - top - bottom) * Math.max(v, 0)) / max;
      const x = left + slot * i + (slot - bw) / 2;
      const y = h - bottom - bh;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${INK}" rx="2"/><text x="${(x + bw / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="${INK}">${esc(fmtNum(v, locale))}</text><text x="${(x + bw / 2).toFixed(1)}" y="${h - 7}" text-anchor="middle" font-size="9" fill="${MID}">${esc(labels[i])}</text>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}" width="100%"><line x1="${left}" x2="${w - left}" y1="${h - bottom}" y2="${h - bottom}" stroke="${SOFT}"/>${bars}</svg>`;
}

function linesSvg(
  labels: string[],
  series: { name: string; values: number[]; color: string; dash?: string }[],
  locale: SimLocale,
  aria: string,
): string {
  const w = 520;
  const h = 180;
  const left = 8;
  const right = 8;
  const bottom = 22;
  const top = 26;
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 0));
  const n = labels.length;
  const xAt = (i: number) => (n === 1 ? w / 2 : left + 30 + ((w - left - right - 60) * i) / (n - 1));
  const yAt = (v: number) => h - bottom - ((h - top - bottom) * Math.max(v, 0)) / max;
  const paths = series
    .map((s) => {
      const pts = s.values.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
      const dots = s.values.map((v, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="2.4" fill="${s.color}"/>`).join("");
      return `<polyline points="${pts.join(" ")}" fill="none" stroke="${s.color}" stroke-width="1.6"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>${dots}`;
    })
    .join("");
  const xs = labels.map((l, i) => `<text x="${xAt(i).toFixed(1)}" y="${h - 7}" text-anchor="middle" font-size="9" fill="${MID}">${esc(l)}</text>`).join("");
  const base = series[1] ?? series[0];
  const last = base.values[base.values.length - 1];
  const legend = series
    .map((s, i) => `<g transform="translate(${left + i * 150},12)"><line x1="0" x2="16" y1="0" y2="0" stroke="${s.color}" stroke-width="2"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/><text x="21" y="3" font-size="9" fill="${INK}">${esc(s.name)}</text></g>`)
    .join("");
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}" width="100%"><line x1="${left}" x2="${w - right}" y1="${h - bottom}" y2="${h - bottom}" stroke="${SOFT}"/>${legend}${paths}${xs}<text x="${w - right}" y="${(yAt(last) - 7).toFixed(1)}" text-anchor="end" font-size="9" fill="${INK}">${esc(fmtUsd(last, locale))}</text></svg>`;
}

function stackedSvg(parts: { label: string; value: number; color: string }[], locale: SimLocale, unit: string, aria: string): string {
  const w = 520;
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return "";
  let x = 0;
  const segs = parts
    .filter((p) => p.value > 0)
    .map((p) => {
      const sw = (w * p.value) / total;
      const out = `<rect x="${x.toFixed(1)}" y="0" width="${sw.toFixed(1)}" height="22" fill="${p.color}"/>`;
      x += sw;
      return out;
    })
    .join("");
  const legend = parts
    .filter((p) => p.value > 0)
    .map((p, i) => `<g transform="translate(${(i % 2) * 260},${38 + Math.floor(i / 2) * 16})"><rect width="9" height="9" fill="${p.color}"/><text x="14" y="8" font-size="9" fill="${INK}">${esc(p.label)}: ${esc(fmtNum(p.value, locale, 1, 0))} ${esc(unit)} (${esc(fmtPct((p.value / total) * 100, locale, 1))})</text></g>`)
    .join("");
  const rows = Math.ceil(parts.filter((p) => p.value > 0).length / 2);
  return `<svg viewBox="0 0 ${w} ${40 + rows * 16}" role="img" aria-label="${esc(aria)}" width="100%">${segs}${legend}</svg>`;
}

function shareSvg(items: { label: string; pct: number }[], locale: SimLocale, aria: string): string {
  const w = 520;
  const rowH = 20;
  const rows = items
    .map((it, i) => {
      const bw = ((w - 210) * it.pct) / 100;
      return `<g transform="translate(0,${i * rowH})"><text x="0" y="12" font-size="9.5" fill="${INK}">${esc(it.label.slice(0, 28))}</text><rect x="170" y="3" width="${Math.max(bw, 0).toFixed(1)}" height="11" fill="${INK}" rx="2"/><text x="${(176 + bw).toFixed(1)}" y="12" font-size="9.5" fill="${MID}">${esc(fmtPct(it.pct, locale, 1))}</text></g>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${w} ${items.length * rowH + 4}" role="img" aria-label="${esc(aria)}" width="100%">${rows}</svg>`;
}

export interface ReportOptions {
  input: SimulatorInput;
  result: SimulationResult;
  locale: SimLocale;
  now: Date;
  mode: "full" | "summary";
  /** Dirección absoluta del logotipo oficial (no se genera ni modifica ninguna versión de la marca). */
  logoUrl?: string;
}

const CSS = `
@page { size: A4; margin: 15mm 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 11px/1.5 -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; color: ${INK}; }
header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid ${INK}; padding-bottom: 10px; margin-bottom: 14px; }
header img { height: 64px; width: auto; }
.brand { font-size: 9px; letter-spacing: .18em; color: ${MID}; text-align: right; }
h1 { font-weight: 300; font-size: 22px; letter-spacing: -.02em; line-height: 1.1; margin: 0 0 4px; }
h2 { font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: ${MID}; font-weight: 600; margin: 18px 0 7px; }
.sub { color: ${MID}; margin: 0 0 12px; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.kpi { border: 1px solid #d9d9d9; border-radius: 8px; padding: 8px 10px; break-inside: avoid; }
.kpi small { display: block; color: ${MID}; font-size: 8.5px; letter-spacing: .06em; text-transform: uppercase; }
.kpi strong { display: block; font-size: 17px; font-weight: 300; letter-spacing: -.01em; margin-top: 2px; }
.kpi.accent strong { color: ${GREEN}; }
table { width: 100%; border-collapse: collapse; margin: 0 0 4px; }
th, td { padding: 4px 6px; border-bottom: 1px solid #e6e6e6; text-align: right; vertical-align: top; }
th { font-size: 8.5px; letter-spacing: .05em; text-transform: uppercase; color: ${MID}; font-weight: 600; }
th:first-child, td:first-child { text-align: left; }
tr.total td { font-weight: 600; border-top: 1px solid ${INK}; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.chart { break-inside: avoid; margin-bottom: 8px; }
.chart h3 { font-size: 10.5px; font-weight: 600; margin: 8px 0 4px; }
ul { margin: 0; padding-left: 15px; } li { margin-bottom: 3px; }
.note { color: ${MID}; font-size: 9.5px; margin-top: 4px; }
footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #d9d9d9; color: ${MID}; font-size: 9px; }
.pb { break-before: page; }
`;

export function buildReportHtml(o: ReportOptions): string {
  const { input, result: r, locale, now, mode } = o;
  const c: Copy = COPY[locale];
  const usd = (n: number | null, digits = 0) => fmtUsd(n, locale, digits);
  const pctf = (n: number | null) => fmtPct(n, locale);
  const t = r.base.totals;
  const labelsYears = r.base.years.map((y) => `${c.table.year} ${y.year}`);
  const useNet = r.hasExpenses;

  const kpi = (label: string, value: string, sub?: string, accent = false) =>
    `<div class="kpi${accent ? " accent" : ""}"><small>${esc(label)}</small><strong>${esc(value)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;

  const kpis = [
    kpi(c.dash.capital, usd(r.capitalUsd)),
    kpi(c.dash.valuePerHa, usd(r.valuePerHaUsd)),
    kpi(c.dash.accumulated, usd(t.grossUsd), `${c.dash.production}: ${fmtTonnes(t.tonnesEq, locale)}`),
    kpi(c.dash.grossAnnual, usd(t.avgAnnualGrossUsd)),
    kpi(c.dash.roiAccum, pctf(t.roiGrossAccumPct)),
    kpi(c.dash.roiAvg, pctf(t.roiGrossAnnualAvgPct), undefined, true),
    kpi(c.dash.monthly, usd(t.monthlyEquivalentGrossUsd)),
    ...(useNet ? [kpi(c.dash.netAnnual, usd(t.avgAnnualNetUsd), `${c.dash.roiAccum} (${c.dash.netBasis}): ${pctf(t.roiNetAccumPct)}`)] : []),
    kpi(c.dash.evolution, pctf(t.firstToLastGrossPct), fill(c.dash.evolutionSub, { n: r.base.years.length })),
  ].join("");

  const scenarioRows = r.scenarios
    .map(
      (s) =>
        `<tr><td>${esc(c.scenarioNames[s.key])}</td><td>${esc(fmtPct((s.priceFactor - 1) * 100, locale, 1))}</td><td>${esc(usd(s.run.totals.grossUsd))}</td><td>${esc(usd(s.run.totals.netUsd))}</td><td>${esc(pctf(s.run.totals.roiGrossAccumPct))}</td><td>${esc(pctf(s.run.totals.roiGrossAnnualAvgPct))}</td></tr>`,
    )
    .join("");
  const scenarioTable = `<table><thead><tr><th>${esc(c.dash.scenario)}</th><th>${esc(c.dash.priceChange)}</th><th>${esc(c.table.gross)}</th><th>${esc(c.table.net)}</th><th>${esc(c.dash.roiAccum)}</th><th>${esc(c.dash.roiAvg)}</th></tr></thead><tbody>${scenarioRows}</tbody></table>`;

  const header = `<header><div>${o.logoUrl ? `<img src="${esc(o.logoUrl)}" alt="Alba Capital"/>` : "<strong>ALBA CAPITAL</strong>"}</div><div class="brand">${esc(c.eyebrow)}<br/>${esc(c.report.calcDate)}: ${esc(fmtDate(now, locale))}</div></header>`;
  const footer = `<footer>${esc(c.notes.general)}<br/>${esc(c.report.footer)}</footer>`;

  if (mode === "summary") {
    return page(
      locale,
      c.report.summary,
      `${header}<h1>${esc(c.report.summary)}</h1><p class="sub">${esc(c.title)} · ${esc(fill(c.report.contractYears, { n: input.years, periodicity: c.periodicities[input.periodicity].toLowerCase() }))}</p>
<div class="kpis">${kpis}</div>
<h2>${esc(c.report.scenarios)}</h2>${scenarioTable}<p class="note">${esc(c.notes.scenarioNote)}</p>
<p class="note">${esc(c.notes.monthlyNote)}</p><p class="note">${esc(c.notes.roiAvgNote)}</p>${footer}`,
    );
  }

  // ----- informe completo -----
  const surface = r.surface;
  const variablesInvestment = `<table><tbody>
<tr><td>${esc(c.fields.acquisitionPrice)}</td><td>${esc(usd(input.acquisitionPriceUsd))}</td></tr>
<tr><td>${esc(c.fields.acquisitionCosts)}</td><td>${esc(usd(input.acquisitionCostsUsd))}</td></tr>
<tr><td>${esc(c.fields.capital)}</td><td>${esc(usd(r.capitalUsd))}</td></tr>
<tr><td>${esc(c.fields.totalSurface)}</td><td>${esc(fmtNum(surface.total, locale, 1, 0))}</td></tr>
<tr><td>${esc(c.fields.agricolaSurface)}</td><td>${esc(fmtNum(surface.agricola, locale, 1, 0))}</td></tr>
<tr><td>${esc(c.fields.ganaderaSurface)}</td><td>${esc(fmtNum(surface.ganadera, locale, 1, 0))}</td></tr>
<tr><td>${esc(c.fields.monteSurface)}</td><td>${esc(fmtNum(surface.monte, locale, 1, 0))}</td></tr>
<tr><td>${esc(c.fields.valuePerHa)}</td><td>${esc(usd(r.valuePerHaUsd))}</td></tr>
<tr><td>${esc(c.report.contract)}</td><td>${esc(fill(c.report.contractYears, { n: input.years, periodicity: c.periodicities[input.periodicity].toLowerCase() }))}</td></tr>
${useNet ? `<tr><td>${esc(c.fields.expensesPct)}</td><td>${esc(fmtPct(input.expenses.pctOfGross, locale, 1))}</td></tr>` : ""}
</tbody></table>`;

  const leaseHead = `<tr><th>${esc(c.fields.lineLabel)}</th><th>${esc(c.fields.lineCategory)}</th><th>${esc(c.fields.lineHectares)}</th><th>${esc(c.fields.lineProduct)}</th><th>${esc(c.fields.lineUnit)}</th>${r.base.years.map((y) => `<th>${esc(fill(c.fields.canonYear, { n: y.year }))}</th>`).join("")}</tr>`;
  const leaseRows = input.lines
    .map(
      (l) =>
        `<tr><td>${esc(lineName(input, input.lines.indexOf(l), c))}</td><td>${esc(c.categories[l.category])}</td><td>${esc(fmtNum(l.hectares, locale, 1, 0))}</td><td>${esc(l.unit === "usd_ha" ? DASH : c.products[l.product])}</td><td>${esc(c.unitsShort[l.unit])}</td>${r.base.years.map((_, i) => `<td>${esc(fmtNum(l.canonByYear[Math.min(i, l.canonByYear.length - 1)], locale, 2))}</td>`).join("")}</tr>`,
    )
    .join("");

  const usedProducts = Array.from(new Set(input.lines.filter((l) => l.unit !== "usd_ha").map((l) => l.product)));
  const quoteRows = usedProducts
    .map((p) => {
      const q = input.quotes[p];
      if (!q) return "";
      const prices = r.base.years.map((_, i) => fmtNum(q.priceByYear[Math.min(i, q.priceByYear.length - 1)], locale, 2)).join(" · ");
      const src =
        q.source === "test"
          ? c.fields.sourceTest
          : q.source === "feed"
            ? `${c.fields.sourceFeed}${q.sourceName ? ` · ${q.sourceName}` : ""}`
            : c.fields.sourceManual;
      return `<tr><td>${esc(c.products[p])}</td><td>${esc(prices)}</td><td>${esc(q.currency)} ${esc(c.priceUnits[q.priceUnit])}</td><td>${esc(src)}</td><td>${esc(q.asOf ? fmtIsoDate(q.asOf, locale) : c.report.notSet)}</td></tr>`;
    })
    .join("");
  const fxLine = Object.values(input.quotes).some((q) => q?.currency === "ARS") ? `<p class="note">${esc(c.fields.fx)}: ${esc(fmtNum(input.fxRate, locale, 2))}</p>` : "";

  const annualHead = `<tr><th>${esc(c.table.year)}</th><th>${esc(c.table.production)}</th><th>${esc(c.table.gross)}</th>${useNet ? `<th>${esc(c.table.expenses)}</th><th>${esc(c.table.net)}</th>` : ""}<th>${esc(c.table.perPeriod)}</th><th>${esc(c.table.roi)}</th><th>${esc(c.table.change)}</th></tr>`;
  const annualRows = r.base.years
    .map(
      (y) =>
        `<tr><td>${y.year}</td><td>${esc(fmtNum(y.tonnesEq, locale, 2))}</td><td>${esc(usd(y.grossUsd))}</td>${useNet ? `<td>${esc(usd(y.expensesUsd))}</td><td>${esc(usd(y.netUsd))}</td>` : ""}<td>${esc(usd(y.paymentPerPeriodUsd))}</td><td>${esc(pctf(y.roiGrossPct))}</td><td>${esc(pctf(y.yoyGrossPct))}</td></tr>`,
    )
    .join("");
  const annualTotal = `<tr class="total"><td>${esc(c.table.total)}</td><td>${esc(fmtNum(t.tonnesEq, locale, 2))}</td><td>${esc(usd(t.grossUsd))}</td>${useNet ? `<td>${esc(usd(t.expensesUsd))}</td><td>${esc(usd(t.netUsd))}</td>` : ""}<td></td><td>${esc(pctf(t.roiGrossAccumPct))}</td><td>${esc(pctf(t.firstToLastGrossPct))}</td></tr>`;

  const chartYear = barsSvg(labelsYears, r.base.years.map((y) => y.grossUsd), locale, c.charts.byYear);
  const [cons, base, fav] = r.scenarios;
  const chartCum = linesSvg(
    labelsYears,
    [
      { name: c.scenarioNames.conservative, values: cons.run.years.map((y) => y.cumulativeGrossUsd), color: MID, dash: "4 3" },
      { name: c.scenarioNames.base, values: base.run.years.map((y) => y.cumulativeGrossUsd), color: INK },
      { name: c.scenarioNames.favorable, values: fav.run.years.map((y) => y.cumulativeGrossUsd), color: SOFT },
    ],
    locale,
    c.charts.cumulative,
  );
  const catColor: Record<Category | "other", string> = { agricola: INK, ganadera: MID, monte: SOFT, other: "#e3e3e3" };
  const chartTerritory = stackedSvg(
    [...CATEGORIES.map((k) => ({ label: c.categories[k], value: surface[k], color: catColor[k] })), { label: c.categories.other, value: surface.other, color: catColor.other }],
    locale,
    c.charts.hectares,
    c.charts.territory,
  );
  const chartShare = shareSvg(
    r.byLine.map((l, i) => ({ label: lineName(input, i, c), pct: l.sharePct })),
    locale,
    c.charts.distribution,
  );

  const wealth = r.wealth;
  const wealthBlock = wealth.enabled
    ? `<h2>${esc(c.wealth.title)}</h2><table><tbody>
<tr><td>${esc(c.wealth.initial)}</td><td>${esc(usd(wealth.initialValueUsd))}</td></tr>
<tr><td>${esc(c.fields.wealthAnnual)}</td><td>${esc(fmtPct(wealth.annualPct, locale, 2))}</td></tr>
<tr><td>${esc(c.fields.wealthHorizon)}</td><td>${wealth.horizonYears}</td></tr>
<tr><td>${esc(c.wealth.projected)}</td><td>${esc(usd(wealth.projectedValueUsd))}</td></tr>
<tr><td>${esc(c.wealth.appreciation)}</td><td>${esc(usd(wealth.appreciationUsd))}</td></tr>
<tr><td>${esc(c.wealth.rent)}</td><td>${esc(usd(wealth.accumulatedNetRentUsd))}</td></tr>
<tr class="total"><td>${esc(c.wealth.combined)}</td><td>${esc(usd(wealth.combinedUsd))}</td></tr>
<tr><td>${esc(c.wealth.totalReturn)}</td><td>${esc(pctf(wealth.totalReturnPct))}</td></tr></tbody></table>
<p class="note">${esc(c.wealth.totalReturnNote)} ${wealth.rentBeyondContract ? esc(c.notes.wealthBeyond) : ""}</p>`
    : "";

  return page(
    locale,
    c.report.title,
    `${header}<h1>${esc(c.report.title)}</h1><p class="sub">${esc(c.title)}</p>
<h2>${esc(c.report.summary)}</h2><div class="kpis">${kpis}</div>
<h2>${esc(c.report.variables)}</h2>
<div class="two"><div>${variablesInvestment}</div><div class="chart"><h3>${esc(c.charts.territory)}</h3>${chartTerritory}</div></div>
<table><thead>${leaseHead}</thead><tbody>${leaseRows}</tbody></table>
<h2>${esc(c.report.quotes)}</h2>
<table><thead><tr><th>${esc(c.fields.lineProduct)}</th><th>${esc(c.fields.quotePrice)}</th><th>${esc(c.fields.currency)}</th><th>${esc(c.report.source)}</th><th>${esc(c.report.date)}</th></tr></thead><tbody>${quoteRows}</tbody></table>${fxLine}
<div class="pb"></div>
<h2>${esc(c.report.results)}</h2>
<table><thead>${annualHead}</thead><tbody>${annualRows}${annualTotal}</tbody></table>
<div class="two"><div class="chart"><h3>${esc(c.charts.byYear)}</h3>${chartYear}</div><div class="chart"><h3>${esc(c.charts.cumulative)}</h3>${chartCum}</div></div>
<div class="chart"><h3>${esc(c.charts.distribution)}</h3>${chartShare}</div>
<h2>${esc(c.report.scenarios)}</h2>${scenarioTable}<p class="note">${esc(c.notes.scenarioNote)}</p>
${wealthBlock}
<h2>${esc(c.report.methodology)}</h2><ul>${c.report.methodologyItems.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
<p class="note">${esc(c.notes.monthlyNote)}</p>${footer}`,
  );
}

function page(locale: SimLocale, title: string, body: string): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

export function reportFileTitle(locale: SimLocale, now: Date): string {
  return `${COPY[locale].report.title} ${localIsoDate(now)}`;
}

