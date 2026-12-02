import { describe, expect, it } from "vitest";
import { createDefaultInput } from "../src/features/rent-simulator/defaults";
import { simulate } from "../src/features/rent-simulator/engine";
import { buildCsv, buildReportHtml, escapeHtml } from "../src/features/rent-simulator/exports";

const NOW = new Date("2026-12-01T15:00:00Z");

function build(mutate?: (i: ReturnType<typeof createDefaultInput>) => void) {
  const input = createDefaultInput();
  mutate?.(input);
  const out = simulate(input);
  if (!out.valid) throw new Error("simulación inválida");
  return { input, result: out.result };
}

describe("CSV", () => {
  it("es-AR: BOM, punto y coma, coma decimal y los valores del caso de Fraga", () => {
    const { input, result } = build();
    const csv = buildCsv(input, result, "es-AR", NOW);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("271882,31");
    expect(csv).toContain("7,77");
    expect(csv).toContain(";");
    expect(csv.split("\r\n").length).toBeGreaterThan(15);
  });

  it("en-US: coma como separador y punto decimal", () => {
    const { input, result } = build();
    const csv = buildCsv(input, result, "en-US", NOW);
    expect(csv).toContain("271882.31");
    expect(csv).not.toContain("271882,31");
  });

  it("neutraliza fórmulas de Excel en los textos cargados por el usuario", () => {
    const { input, result } = build((i) => {
      i.lines[0].label = '=HYPERLINK("http://x")';
      i.lines[1].label = "@SUM(1)";
    });
    const csv = buildCsv(input, result, "es-AR", NOW);
    expect(csv).toContain("\"'=HYPERLINK(");
    expect(csv).toContain("'@SUM(1)");
    expect(csv).not.toMatch(/(^|;)=HYPERLINK/m);
  });

  it("escapa comillas y separadores dentro de un texto", () => {
    const { input, result } = build((i) => {
      i.lines[0].label = 'Lote "A"; norte';
    });
    expect(buildCsv(input, result, "es-AR", NOW)).toContain('"Lote ""A""; norte"');
  });
});

describe("informe imprimible", () => {
  const full = (m?: Parameters<typeof build>[0]) => {
    const { input, result } = build(m);
    return buildReportHtml({ input, result, locale: "es-AR", now: NOW, mode: "full", logoUrl: "https://example.com/logo.webp" });
  };

  it("incluye variables, resultados, cotizaciones, fecha, gráficos y aclaraciones", () => {
    const html = full();
    for (const text of [
      "Variables utilizadas",
      "Resultados financieros",
      "Cotizaciones de referencia",
      "Aclaraciones metodológicas",
      "Fecha de cálculo",
      "Dato de prueba (editable)",
      "USD 271.882",
      "7,77%",
      "2,59%",
      "ni una TIR",
      "Conservador",
      "Favorable",
    ]) {
      expect(html).toContain(text);
    }
    expect((html.match(/<svg /g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(html).toContain("<title>");
    expect(html).toContain('lang="es-AR"');
    expect(html).toContain("https://example.com/logo.webp");
  });

  it("la síntesis ejecutiva es más corta y conserva las aclaraciones clave", () => {
    const { input, result } = build();
    const summary = buildReportHtml({ input, result, locale: "es-AR", now: NOW, mode: "summary" });
    const fullHtml = full();
    expect(summary.length).toBeLessThan(fullHtml.length);
    expect(summary).toContain("Síntesis ejecutiva");
    expect(summary).toContain("referencia matemática");
  });

  it("escapa HTML en los textos del usuario (nombres de líneas)", () => {
    const html = full((i) => {
      i.lines[0].label = '<script>alert(1)</script><img src=x onerror="x()">';
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });

  it("se genera en los tres idiomas", () => {
    const { input, result } = build();
    for (const [locale, word] of [["en-US", "Methodological notes"], ["pt-BR", "Esclarecimentos metodológicos"], ["es-AR", "Aclaraciones metodológicas"]] as const) {
      const html = buildReportHtml({ input, result, locale, now: NOW, mode: "full" });
      expect(html).toContain(word);
    }
  });

  it("con gastos agrega las columnas de renta neta; con valorización agrega la proyección", () => {
    const html = full((i) => {
      i.expenses = { fixedUsdByYear: [1000, 1000, 1000], pctOfGross: 5 };
      i.appreciation = { enabled: true, annualPct: 4, horizonYears: 3 };
    });
    expect(html).toContain("Renta neta");
    expect(html).toContain("Proyección patrimonial");
    expect(html).toContain("Valor patrimonial proyectado");
  });

  it("escapeHtml neutraliza los caracteres peligrosos", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  });
});
