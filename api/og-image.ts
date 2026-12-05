import type { VercelRequest, VercelResponse } from "@vercel/node";
import { composeOgImage } from "../server/og/image.js";
import { loadPublicFicha, photoUrl, siteOrigin } from "../server/og/ficha.js";

const MAX_BYTES = 12 * 1024 * 1024;

async function download(url: string): Promise<Buffer> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (!(r.headers.get("content-type") ?? "").startsWith("image/")) throw new Error("no es una imagen");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("imagen demasiado grande");
  return buf;
}

/**
 * Imagen de vista previa (1200×630) de una ficha publicada: su portada con el logo de Alba Capital como marca de agua.
 * Si la ficha no existe, no está publicada o algo falla, redirige a la imagen genérica del sitio.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = siteOrigin(req.headers);
  const slug = String(req.query.slug ?? "").toLowerCase();
  try {
    const ficha = await loadPublicFicha(slug);
    const src = ficha?.photoPath ? photoUrl(ficha.photoPath, origin) : null;
    if (!ficha || !src) throw new Error("sin portada");
    const [photo, logo] = await Promise.all([download(src), download(`${origin}/og/alba-logo-white.webp`)]);
    const jpg = await composeOgImage(photo, logo);
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).send(jpg);
  } catch {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.redirect(302, `${origin}/og-image.jpg`);
  }
}
