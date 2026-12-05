import { describe, expect, it } from "vitest";
import { isSafeMediaSrc } from "../src/lib/safeMedia";

describe("direcciones de imagen y video de una ficha", () => {
  it("acepta rutas del sitio y enlaces https", () => {
    expect(isSafeMediaSrc("/oportunidades/mi-ficha/01.webp")).toBe(true);
    expect(isSafeMediaSrc("/oportunidades/mi-ficha/recorrido.mp4")).toBe(true);
    expect(isSafeMediaSrc("https://alba-capital.vercel.app/x.webp")).toBe(true);
  });

  it("rechaza esquemas peligrosos y direcciones que apuntan a otro sitio", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://example.com/x.webp",
      "//evil.com/x.webp",
      "/\\evil.com/x.webp",
      "ftp://x/y",
      "file:///etc/passwd",
      "vbscript:x",
      "oportunidades/sin-barra.webp",
    ]) {
      expect(isSafeMediaSrc(bad), bad).toBe(false);
    }
  });

  it("rechaza vacíos, espacios, caracteres de control, textos enormes y valores que no son texto", () => {
    for (const bad of ["", " /x.webp", "/x y.webp", "/x\n.webp", "/x\u0000.webp", "/" + "a".repeat(600), null, undefined, 5, {}, ["/x.webp"]]) {
      expect(isSafeMediaSrc(bad)).toBe(false);
    }
  });
});
