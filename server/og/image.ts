import sharp from "sharp";

export const OG_W = 1200;
export const OG_H = 630;

/**
 * Imagen de vista previa de una ficha: la portada recortada a 1200×630, una franja oscura abajo con el
 * logo de Alba Capital y el mismo logo, muy tenue, en el centro (marca de agua). Nunca modifica lo que
 * muestra el inmueble: solo suma el sello de la empresa.
 */
export async function composeOgImage(photo: Buffer, logo: Buffer): Promise<Buffer> {
  const base = await sharp(photo).rotate().resize(OG_W, OG_H, { fit: "cover", position: "attention" }).toBuffer();
  const corner = (await sharp(logo).resize({ width: 176 }).png().toBuffer()).toString("base64");
  const faint = (await sharp(logo).resize({ width: 380 }).png().toBuffer()).toString("base64");
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${OG_W}" height="${OG_H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.58" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.82"/>
    </linearGradient>
  </defs>
  <rect width="${OG_W}" height="${OG_H}" fill="url(#g)"/>
  <image x="${(OG_W - 380) / 2}" y="${(OG_H - 380) / 2 - 20}" width="380" height="380" opacity="0.18" xlink:href="data:image/png;base64,${faint}"/>
  <image x="36" y="${OG_H - 176 - 24}" width="176" height="176" opacity="0.96" xlink:href="data:image/png;base64,${corner}"/>
</svg>`,
  );
  return sharp(base)
    .composite([{ input: overlay }])
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}
