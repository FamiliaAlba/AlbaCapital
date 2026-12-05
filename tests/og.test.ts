import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { composeOgImage, OG_H, OG_W } from "../server/og/image";
import { photoUrl, previewDescription, siteOrigin, type PublicFicha } from "../server/og/ficha";

const ficha: PublicFicha = {
  slug: "propiedad-de-prueba",
  title: "Propiedad de prueba",
  tipo: "Propiedad con cabañas",
  descripcion: "Una descripción larga ".repeat(30),
  location: "Real del Padre, San Rafael · Mendoza",
  photoPath: "/oportunidades/propiedad-de-prueba.webp",
  photoAlt: "Vista aérea",
};

describe("imagen de vista previa de una ficha", () => {
  it("devuelve un JPG de 1200×630, liviano, con la portada y el logo", async () => {
    const photo = await sharp({ create: { width: 848, height: 478, channels: 3, background: { r: 90, g: 140, b: 70 } } })
      .jpeg()
      .toBuffer();
    const logo = readFileSync("public/og/alba-logo-white.webp");
    const out = await composeOgImage(photo, logo);
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", OG_W, OG_H]);
    expect(out.length).toBeLessThan(300 * 1024);
    // El sello se nota: la esquina inferior izquierda (logo blanco sobre la franja oscura) es más clara que el resto de la franja.
    const zone = async (left: number, top: number, width: number, height: number) =>
      sharp(await sharp(out).extract({ left, top, width, height }).toBuffer()).stats();
    const corner = await zone(40, OG_H - 180, 160, 150);
    const strip = await zone(700, OG_H - 60, 300, 40);
    expect(corner.channels[0].max).toBeGreaterThan(200);
    expect(corner.channels[0].mean).toBeGreaterThan(strip.channels[0].mean);
  });
});

describe("texto de la vista previa", () => {
  it("antepone tipo y ubicación y recorta en una palabra entera", () => {
    const d = previewDescription(ficha, 190);
    expect(d.startsWith("Propiedad con cabañas · Real del Padre, San Rafael · Mendoza. Una descripción")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(190);
    expect(d.endsWith("…")).toBe(true);
    expect(d).not.toMatch(/\s…$/);
  });

  it("deja el texto entero si es corto", () => {
    expect(previewDescription({ ...ficha, tipo: null, location: null, descripcion: "Corto." })).toBe("Corto.");
  });
});

describe("direcciones", () => {
  it("toma el dominio del pedido solo si es uno conocido", () => {
    expect(siteOrigin({ host: "alba-capital.vercel.app" })).toBe("https://alba-capital.vercel.app");
    expect(siteOrigin({ "x-forwarded-host": "www.albacapital.com, otro" })).toBe("https://www.albacapital.com");
    expect(siteOrigin({ host: "evil.example.com" })).toBe("https://alba-capital.vercel.app");
    expect(siteOrigin({ host: "alba-capital.vercel.app.evil.com" })).toBe("https://alba-capital.vercel.app");
  });

  it("arma la dirección de la foto y rechaza rutas raras", () => {
    const o = "https://alba-capital.vercel.app";
    expect(photoUrl("/oportunidades/x.webp", o)).toBe(`${o}/oportunidades/x.webp`);
    expect(photoUrl("//evil.com/x.webp", o)).toBeNull();
    expect(photoUrl("/oportunidades/../secreto", o)).toBeNull();
    expect(photoUrl("/a b.webp", o)).toBeNull();
  });
});
