import { describe, expect, it } from "vitest";
import { fichaUrl, SHARE_VERSION, shareLinks, shareUrl } from "../src/lib/share";

describe("enlace público de una ficha", () => {
  it("arma origen + /oportunidades/<slug> y no arrastra barras de más", () => {
    expect(fichaUrl("https://alba-capital.vercel.app", "campo-saladillo-1468-ha")).toBe(
      "https://alba-capital.vercel.app/oportunidades/campo-saladillo-1468-ha",
    );
    expect(fichaUrl("https://alba-capital.vercel.app/", "milano-iv-san-luis")).toBe(
      "https://alba-capital.vercel.app/oportunidades/milano-iv-san-luis",
    );
  });

  it("codifica el slug para que nada se cuele en la dirección", () => {
    expect(fichaUrl("https://x.test", "a/b?c=d#e")).toBe("https://x.test/oportunidades/a%2Fb%3Fc%3Dd%23e");
  });
});

describe("enlace que se comparte", () => {
  it("es la dirección pública más la versión de la vista previa", () => {
    expect(shareUrl("https://alba-capital.vercel.app/", "campo-el-mangrullo-1000-ha")).toBe(
      `https://alba-capital.vercel.app/oportunidades/campo-el-mangrullo-1000-ha?v=${SHARE_VERSION}`,
    );
  });

  it("sigue codificando el slug", () => {
    expect(shareUrl("https://x.test", "a/b?c=d#e")).toBe(`https://x.test/oportunidades/a%2Fb%3Fc%3Dd%23e?v=${SHARE_VERSION}`);
  });
});

describe("accesos para compartir", () => {
  const url = "https://alba-capital.vercel.app/oportunidades/milano-iv-san-luis";
  const links = shareLinks(url, "Milano IV — Alba Capital");

  it("WhatsApp lleva el texto y el enlace codificados", () => {
    expect(links.whatsapp.startsWith("https://wa.me/?text=")).toBe(true);
    const text = decodeURIComponent(links.whatsapp.split("text=")[1]);
    expect(text).toBe(`Milano IV — Alba Capital\n${url}`);
  });

  it("el correo lleva asunto y cuerpo codificados", () => {
    expect(links.email.startsWith("mailto:?subject=")).toBe(true);
    const [, subject, body] = /^mailto:\?subject=([^&]*)&body=(.*)$/.exec(links.email)!;
    expect(decodeURIComponent(subject)).toBe("Milano IV — Alba Capital");
    expect(decodeURIComponent(body)).toBe(`Milano IV — Alba Capital\n${url}`);
  });

  it("un título con símbolos no rompe los enlaces", () => {
    const tricky = shareLinks(url, 'A&B "campo" <x> 100%');
    expect(tricky.whatsapp).not.toMatch(/[ "<>]/);
    expect(tricky.email).not.toMatch(/[ "<>]/);
  });
});
