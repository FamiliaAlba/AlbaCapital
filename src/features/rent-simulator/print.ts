/** Utilidades de navegador para exportar: descarga de archivos e impresión en un marco oculto. */

export function downloadText(filename: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Imprime un documento HTML completo sin abrir ventanas emergentes (que algunos navegadores bloquean):
 * lo escribe en un marco oculto, espera las imágenes y abre el cuadro de impresión.
 * Devuelve false si el navegador no permitió preparar la impresión.
 */
export function printHtml(html: string, title: string): Promise<boolean> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0", visibility: "hidden" });
    document.body.appendChild(frame);

    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) {
      frame.remove();
      resolve(false);
      return;
    }

    const previousTitle = document.title;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.title = previousTitle;
      window.setTimeout(() => frame.remove(), 500);
    };

    doc.open();
    doc.write(html);
    doc.close();

    const imagesLoaded = Promise.all(
      Array.from(doc.images).map(
        (img) =>
          new Promise<void>((done) => {
            if (img.complete) return done();
            img.onload = () => done();
            img.onerror = () => done();
          }),
      ),
    );

    Promise.race([imagesLoaded, new Promise<void>((done) => window.setTimeout(done, 2500))]).then(() => {
      try {
        // El nombre sugerido para guardar el PDF sale del título de la página.
        document.title = title;
        win.addEventListener("afterprint", cleanup, { once: true });
        win.focus();
        win.print();
        window.setTimeout(cleanup, 120_000);
        resolve(true);
      } catch {
        cleanup();
        resolve(false);
      }
    });
  });
}
