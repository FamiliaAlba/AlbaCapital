import type { VercelRequest, VercelResponse } from "@vercel/node";
import { loadPublicFicha, previewDescription, siteOrigin, SLUG_RE } from "../server/og/ficha.js";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Cambiar este número obliga a WhatsApp y a Facebook a volver a leer la imagen (por ejemplo si cambia el diseño). */
const IMAGE_VERSION = "1";

interface Card {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  type: "website" | "article";
}

const render = (c: Card) => `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.description)}"><link rel="canonical" href="${esc(c.url)}">
<meta property="og:type" content="${c.type}"><meta property="og:site_name" content="Alba Capital"><meta property="og:locale" content="es_AR">
<meta property="og:title" content="${esc(c.title)}"><meta property="og:description" content="${esc(c.description)}">
<meta property="og:url" content="${esc(c.url)}"><meta property="og:image" content="${esc(c.image)}">
<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(c.imageAlt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(c.title)}">
<meta name="twitter:description" content="${esc(c.description)}"><meta name="twitter:image" content="${esc(c.image)}"></head>
<body><h1>${esc(c.title)}</h1><p>${esc(c.description)}</p><a href="${esc(c.url)}">Ver en Alba Capital</a></body></html>`;

/**
 * HTML mínimo con Open Graph para rastreadores que no ejecutan JavaScript (WhatsApp, Facebook, LinkedIn,
 * Telegram, etc.). vercel.json lo sirve solo a esos user-agents; las personas reciben la SPA normal.
 * Cada ficha publicada muestra su portada con el logo como marca de agua (ver /api/og-image).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = siteOrigin(req.headers);
  const generic = `${origin}/og-image.jpg`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");

  if (req.query.page === "tokenizate") {
    res.setHeader("Cache-Control", "public, s-maxage=3600");
    return res.status(200).send(
      render({
        title: "Tokenizate | Alba Capital",
        description: "Conocé cómo funciona la inversión tokenizada o postulá tu activo para que Alba Capital evalúe sus posibilidades de financiación.",
        url: `${origin}/tokenizate`,
        image: generic,
        imageAlt: "Alba Capital",
        type: "website",
      }),
    );
  }

  const slug = String(req.query.slug ?? "").toLowerCase();
  let card: Card = {
    title: "Alba Capital — Convertimos activos en rendimiento",
    description: "Alba Capital estructura vehículos de inversión inmobiliaria.",
    url: origin,
    image: generic,
    imageAlt: "Alba Capital",
    type: "website",
  };
  let found = false;
  try {
    const f = SLUG_RE.test(slug) ? await loadPublicFicha(slug) : null;
    if (f) {
      found = true;
      card = {
        title: `${f.title} — Alba Capital`,
        description: previewDescription(f),
        url: `${origin}/oportunidades/${f.slug}`,
        image: f.photoPath ? `${origin}/api/og-image?slug=${f.slug}&v=${IMAGE_VERSION}` : generic,
        imageAlt: f.photoAlt,
        type: "article",
      };
    }
  } catch {
    /* se usan los valores por defecto */
  }
  // Una tarjeta genérica de reemplazo (ficha aún no publicada o base sin respuesta) casi no se guarda:
  // si el CDN la retuviera, WhatsApp y Facebook podrían quedarse con ella aunque la ficha ya esté lista.
  res.setHeader("Cache-Control", found ? "public, s-maxage=600, stale-while-revalidate=3600" : "public, s-maxage=15");
  return res.status(200).send(render(card));
}
