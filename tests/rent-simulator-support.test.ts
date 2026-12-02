import { describe, expect, it } from "vitest";
import { createDefaultInput } from "../src/features/rent-simulator/defaults";
import { simulate } from "../src/features/rent-simulator/engine";
import { fmtPct, fmtUsd, parseNumber } from "../src/features/rent-simulator/format";
import {
  buildShareUrl,
  decodeInput,
  encodeInput,
  readSharedInput,
  sanitizeInput,
} from "../src/features/rent-simulator/shareState";

describe("formato de números", () => {
  it("muestra dólares y porcentajes con el separador de cada idioma", () => {
    expect(fmtUsd(271882.31, "es-AR")).toBe("USD 271.882");
    expect(fmtUsd(271882.31, "en-US")).toBe("USD 271,882");
    expect(fmtUsd(-1500, "es-AR")).toBe("-USD 1.500");
    expect(fmtPct(7.768066, "es-AR")).toBe("7,77%");
    expect(fmtPct(7.768066, "en-US")).toBe("7.77%");
  });

  it("devuelve una raya cuando el dato no existe en vez de NaN o Infinity", () => {
    expect(fmtPct(null, "es-AR")).toBe("—");
    expect(fmtUsd(Number.NaN, "es-AR")).toBe("—");
    expect(fmtUsd(Number.POSITIVE_INFINITY, "es-AR")).toBe("—");
  });
});

describe("lectura de números escritos por personas", () => {
  it("entiende miles y decimales en es-AR", () => {
    expect(parseNumber("3.500.000", "es-AR")).toBe(3500000);
    expect(parseNumber("3500000", "es-AR")).toBe(3500000);
    expect(parseNumber("356,03", "es-AR")).toBe(356.03);
    expect(parseNumber("356.03", "es-AR")).toBe(356.03);
    expect(parseNumber("1.234,56", "es-AR")).toBe(1234.56);
    expect(parseNumber("3.500", "es-AR")).toBe(3500);
    expect(parseNumber("3,25", "pt-BR")).toBe(3.25);
  });

  it("entiende miles y decimales en en-US", () => {
    expect(parseNumber("3,500,000", "en-US")).toBe(3500000);
    expect(parseNumber("356.03", "en-US")).toBe(356.03);
    expect(parseNumber("1,234.56", "en-US")).toBe(1234.56);
  });

  it("rechaza lo que no es un número", () => {
    for (const s of ["", "   ", "abc", "12abc", "--5", "1.2.3,4x", "Infinity", "1e5", "."]) {
      expect(parseNumber(s, "es-AR")).toBeNull();
    }
  });
});

describe("enlaces para compartir", () => {
  it("ida y vuelta: el enlace reproduce exactamente la simulación", () => {
    const input = createDefaultInput();
    input.acquisitionPriceUsd = 4_200_000;
    input.quotes.soja!.priceByYear = [300, 320, 340];
    const back = decodeInput(encodeInput(input));
    expect(back).not.toBeNull();
    const a = simulate(input);
    const b = simulate(back!);
    expect(a.valid && b.valid).toBe(true);
    if (a.valid && b.valid) expect(b.result.base.totals.grossUsd).toBeCloseTo(a.result.base.totals.grossUsd, 9);
  });

  it("arma la dirección sin arrastrar otros parámetros y la vuelve a leer", () => {
    const input = createDefaultInput();
    const url = buildShareUrl(input, "https://alba-capital.vercel.app/invertir?utm_source=x&token=secreto#otro");
    expect(url).not.toContain("secreto");
    expect(url).not.toContain("utm_source");
    expect(url.startsWith("https://alba-capital.vercel.app/invertir?sim=")).toBe(true);
    expect(url.endsWith("#simulador")).toBe(true);
    const search = new URL(url).search;
    expect(readSharedInput(search)).not.toBeNull();
  });

  it("no expone claves ni datos de cuenta: solo parámetros de la simulación", () => {
    const json = JSON.stringify(createDefaultInput()).toLowerCase();
    for (const word of ["key", "token", "password", "email", "secret"]) expect(json).not.toContain(word);
  });

  it("descarta códigos dañados, de otra versión o demasiado grandes", () => {
    expect(decodeInput("%%%")).toBeNull();
    expect(decodeInput("")).toBeNull();
    expect(decodeInput(null)).toBeNull();
    expect(decodeInput("a".repeat(7000))).toBeNull();
    expect(decodeInput(btoa(JSON.stringify({ v: 99, i: createDefaultInput() })))).toBeNull();
    expect(decodeInput("e30")).toBeNull(); // {}
  });

  it("acota y sanea los valores recibidos", () => {
    const hostile = {
      acquisitionPriceUsd: 1e30,
      years: 999,
      surface: { total: -5, agricola: "mucho", ganadera: null, monte: 10 },
      lines: [
        { id: "<script>", label: "<img src=x onerror=alert(1)>Agrícola", category: "otra", hectares: Infinity, product: "oro", unit: "libras", canonByYear: ["x", -4, 1e99] },
      ],
      quotes: { soja: { currency: "EUR", priceUnit: "libra", priceByYear: [-1, "a"], source: "oficial", asOf: "ayer" } },
      periodicity: "diaria",
      scenarios: { conservativeDropPct: 500, favorableRisePct: -3 },
      appreciation: { enabled: "sí", annualPct: 1000, horizonYears: 0.2 },
    };
    const s = sanitizeInput(hostile)!;
    expect(s).not.toBeNull();
    expect(s.years).toBe(10);
    expect(s.acquisitionPriceUsd).toBe(1e12);
    expect(s.surface.total).toBe(0);
    expect(s.lines[0].label).not.toMatch(/[<>]/);
    expect(s.lines[0].id).toMatch(/^[a-z0-9_-]+$/i);
    expect(s.lines[0].category).toBe("agricola");
    expect(s.lines[0].product).toBe("soja");
    expect(s.lines[0].unit).toBe("quintal");
    expect(s.lines[0].hectares).toBe(0); // Infinity no es un dato válido
    expect(s.lines[0].canonByYear.every((c) => Number.isFinite(c) && c >= 0)).toBe(true);
    expect(s.quotes.soja!.currency).toBe("USD");
    expect(s.quotes.soja!.priceUnit).toBe("tonne");
    expect(s.quotes.soja!.source).toBe("manual");
    expect(s.quotes.soja!.asOf).toBeUndefined();
    expect(s.periodicity).toBe("annual");
    expect(s.scenarios.conservativeDropPct).toBe(100);
    expect(s.scenarios.favorableRisePct).toBe(0);
    expect(s.appreciation.enabled).toBe(false);
    expect(s.appreciation.annualPct).toBe(100);
    expect(s.appreciation.horizonYears).toBe(1);
  });

  it("limita la cantidad de líneas y corrige ids repetidos", () => {
    const input = createDefaultInput();
    const many = Array.from({ length: 30 }, () => ({ ...input.lines[0], id: "igual" }));
    const s = sanitizeInput({ ...input, lines: many })!;
    expect(s.lines.length).toBe(12);
    expect(new Set(s.lines.map((l) => l.id)).size).toBe(12);
  });
});

describe("fecha local para los nombres de archivo", () => {
  it("usa el día del reloj local, no el de UTC", async () => {
    const { localIsoDate } = await import("../src/features/rent-simulator/format");
    // 23:30 locales del 1/12: en UTC (-3) ya sería el 2/12
    expect(localIsoDate(new Date(2026, 11, 1, 23, 30))).toBe("2026-12-01");
    expect(localIsoDate(new Date(2026, 0, 5, 0, 5))).toBe("2026-01-05");
  });
});
