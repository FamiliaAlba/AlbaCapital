/** Formato y lectura de números para la presentación. Código puro (sin React ni DOM). */

export type SimLocale = "es-AR" | "en-US" | "pt-BR";

const EM_DASH = "—";

function nf(locale: SimLocale, digits: number, min = digits): Intl.NumberFormat {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: digits });
}

export function fmtNum(n: number | null | undefined, locale: SimLocale, digits = 0, min = digits): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return EM_DASH;
  return nf(locale, digits, min).format(n);
}

/** "USD 271.882". Los negativos llevan el signo adelante. */
export function fmtUsd(n: number | null | undefined, locale: SimLocale, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return EM_DASH;
  const sign = n < 0 && Math.round(Math.abs(n) * 10 ** digits) > 0 ? "-" : "";
  return `${sign}USD ${nf(locale, digits).format(Math.abs(n))}`;
}

/** "7,77%". Devuelve "—" cuando el indicador no puede calcularse. */
export function fmtPct(n: number | null | undefined, locale: SimLocale, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return EM_DASH;
  return `${nf(locale, digits).format(n)}%`;
}

/** "90 mil" / "90k": para los ejes de los gráficos. */
export function fmtCompact(n: number, locale: SimLocale): string {
  if (!Number.isFinite(n)) return EM_DASH;
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function fmtTonnes(n: number | null | undefined, locale: SimLocale): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return EM_DASH;
  return `${nf(locale, 2).format(n)} t`;
}

/** AAAA-MM-DD según el reloj local (no UTC: de noche en Argentina UTC ya es el día siguiente). */
export function localIsoDate(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function fmtDate(date: Date, locale: SimLocale): string {
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "long", year: "numeric" }).format(date);
}

/** AAAA-MM-DD → fecha legible; si no es una fecha válida devuelve el texto original. */
export function fmtIsoDate(iso: string | undefined, locale: SimLocale): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso ?? EM_DASH;
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : fmtDate(d, locale);
}

/**
 * Lee un número escrito por una persona. Acepta "3.500.000", "3,500,000", "356,03", "356.03".
 * Con un solo separador y tres dígitos detrás, en es-AR y pt-BR se toma como separador de miles
 * ("3.500" = 3500); en en-US, la coma es de miles y el punto decimal. Devuelve null si no es un número.
 */
export function parseNumber(text: string, locale: SimLocale): number | null {
  const s = text.trim().replace(/\s/g, ""); // \s incluye el espacio duro
  if (s === "" || !/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const negative = s.startsWith("-");
  const body = negative ? s.slice(1) : s;
  const lastDot = body.lastIndexOf(".");
  const lastComma = body.lastIndexOf(",");
  let normalized: string;

  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? "." : ",";
    const thousandSep = decimalSep === "." ? "," : ".";
    normalized = body.split(thousandSep).join("").replace(decimalSep, ".");
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? "." : ",";
    const parts = body.split(sep);
    const repeated = parts.length > 2;
    const looksLikeThousands = parts[parts.length - 1].length === 3 && parts[0].length >= 1 && parts[0].length <= 3;
    const thousandsLocale = sep === "." ? locale !== "en-US" : locale === "en-US";
    if (repeated || (looksLikeThousands && thousandsLocale)) {
      if (repeated && !parts.slice(1).every((p) => p.length === 3)) return null;
      normalized = parts.join("");
    } else {
      normalized = parts.join(".");
    }
  } else {
    normalized = body;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}
