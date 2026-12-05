/**
 * Datos PÚBLICOS de una ficha para las vistas previas de enlaces (WhatsApp, Facebook, etc.).
 * Usa solo la clave pública del sitio: la base ya limita la lectura a fichas publicadas (RLS),
 * así que no hace falta —ni se usa— ninguna clave de administrador.
 */
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface PublicFicha {
  slug: string;
  title: string;
  tipo: string | null;
  descripcion: string;
  location: string | null;
  photoPath: string | null;
  photoAlt: string;
}

const clean = (v: string | undefined) => (v && v.trim() ? v.trim().replace(/\/+$/, "") : undefined);

export const supabaseBase = () => clean(process.env.SUPABASE_URL) ?? clean(process.env.VITE_SUPABASE_URL);
const publicKey = () =>
  clean(process.env.VITE_SUPABASE_PUBLISHABLE_KEY) ??
  clean(process.env.SUPABASE_PUBLISHABLE_KEY) ??
  clean(process.env.SUPABASE_ANON_KEY) ??
  clean(process.env.VITE_SUPABASE_ANON_KEY);

/** Dominios desde los que se acepta construir direcciones (evita que un encabezado Host falso nos haga pedir otro sitio). */
const HOST_OK = /^(([a-z0-9-]+\.)*vercel\.app|([a-z0-9-]+\.)*albacapital\.com|localhost(:\d+)?|127\.0\.0\.1(:\d+)?)$/i;

export function siteOrigin(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers["x-forwarded-host"] ?? headers.host;
  const host = (Array.isArray(raw) ? raw[0] : raw)?.split(",")[0].trim() ?? "";
  if (host && HOST_OK.test(host)) {
    const local = /^(localhost|127\.)/.test(host);
    return `${local ? "http" : "https"}://${host}`;
  }
  return "https://alba-capital.vercel.app";
}

/** Fotos propias del sitio (“/oportunidades/…”) o archivos del almacenamiento público de la base. */
export function photoUrl(photoPath: string, origin: string): string | null {
  if (photoPath.startsWith("/")) {
    return /^\/[A-Za-z0-9._\-/%]+$/.test(photoPath) && !photoPath.includes("..") && !photoPath.startsWith("//")
      ? `${origin}${photoPath}`
      : null;
  }
  const base = supabaseBase();
  if (!base || !/^[A-Za-z0-9._\-/%]+$/.test(photoPath) || photoPath.includes("..")) return null;
  return `${base}/storage/v1/object/public/opportunity-photos/${photoPath}`;
}

export async function loadPublicFicha(slug: string): Promise<PublicFicha | null> {
  const base = supabaseBase();
  const key = publicKey();
  if (!base || !key || !SLUG_RE.test(slug) || slug.length > 120) return null;
  const url =
    `${base}/rest/v1/opportunities?select=slug,location,photo_path,photo_alt,` +
    `opportunity_translations(locale,title,tipo,descripcion)&slug=eq.${slug}&status=eq.published&archived_at=is.null&limit=1`;
  const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return null;
  const rows = (await r.json()) as {
    slug: string;
    location: string | null;
    photo_path: string | null;
    photo_alt: string | null;
    opportunity_translations: { locale: string; title: string; tipo: string | null; descripcion: string | null }[];
  }[];
  const row = rows[0];
  if (!row) return null;
  const tr = row.opportunity_translations.find((t) => t.locale === "es-AR") ?? row.opportunity_translations[0];
  if (!tr?.title) return null;
  return {
    slug: row.slug,
    title: tr.title,
    tipo: tr.tipo,
    descripcion: tr.descripcion ?? "",
    location: row.location,
    photoPath: row.photo_path,
    photoAlt: row.photo_alt ?? tr.title,
  };
}

/** Descripción corta para la vista previa: tipo · ubicación. Texto de la ficha, recortado en una palabra entera. */
export function previewDescription(f: PublicFicha, max = 190): string {
  const head = [f.tipo, f.location].filter(Boolean).join(" · ");
  const body = f.descripcion.replace(/\s+/g, " ").trim();
  const text = head ? `${head}. ${body}` : body;
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length).replace(/[.,;:\s]+$/, "")}…`;
}
