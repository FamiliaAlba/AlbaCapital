/** Dirección pública de una ficha: el origen del sitio + /oportunidades/<slug>, sin parámetros ni ancla. */
export function fichaUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/+$/, "")}/oportunidades/${encodeURIComponent(slug)}`;
}

/**
 * Versión de la vista previa. WhatsApp guarda por dirección lo primero que lee de un enlace: si lo leyó cuando la
 * ficha todavía no estaba lista, sigue mostrándolo sin imagen. Los enlaces que arma el botón Compartir llevan
 * `?v=<versión>` para que cuenten como una dirección nueva y se vuelvan a leer. Subir el número fuerza una nueva lectura.
 */
export const SHARE_VERSION = "2";

/** Dirección que se comparte (la pública más la versión de la vista previa). La ficha se abre igual: el sitio ignora el parámetro. */
export function shareUrl(origin: string, slug: string): string {
  return `${fichaUrl(origin, slug)}?v=${SHARE_VERSION}`;
}

export interface ShareLinks {
  whatsapp: string;
  email: string;
}

/** Enlaces para compartir por WhatsApp y por correo. El texto y la dirección viajan codificados. */
export function shareLinks(url: string, text: string): ShareLinks {
  const message = `${text}\n${url}`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
    email: `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(message)}`,
  };
}
