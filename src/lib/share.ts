/** Dirección pública de una ficha: el origen del sitio + /oportunidades/<slug>, sin parámetros ni ancla. */
export function fichaUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/+$/, "")}/oportunidades/${encodeURIComponent(slug)}`;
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
