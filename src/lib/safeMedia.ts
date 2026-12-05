/**
 * Dirección de imagen o video que una ficha puede cargar: solo rutas del propio sitio ("/oportunidades/…")
 * o enlaces https. Se rechazan javascript:, data:, http:, direcciones sin protocolo ("//otro.com") y
 * variantes con barra invertida que los navegadores tratan como "//".
 */
export const isSafeMediaSrc = (src: unknown): src is string => {
  if (typeof src !== "string" || src.length === 0 || src.length > 500) return false;
  if (/\s/.test(src)) return false;
  for (let i = 0; i < src.length; i++) {
    const code = src.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false; // caracteres de control
  }
  if (src.startsWith("/")) return !src.startsWith("//") && !src.startsWith("/\\");
  return src.startsWith("https://");
};
