import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { GalleryImage, OpportunityVideo } from "@/hooks/useOpportunityDetail";
import { isSafeMediaSrc as safeSrc } from "@/lib/safeMedia";


interface OpportunityGalleryProps {
  title: string;
  images?: GalleryImage[];
  video?: OpportunityVideo;
}

/**
 * Galería de una ficha: video de recorrido (con portada, sin reproducción automática) y fotos en grilla
 * que se amplían en una ventana con flechas y teclado. Si la ficha no trae imágenes ni video, no muestra nada.
 */
const OpportunityGallery = ({ title, images, video }: OpportunityGalleryProps) => {
  const photos = (images ?? []).filter((i) => safeSrc(i.src));
  const clip = video && safeSrc(video.src) ? video : null;
  const [open, setOpen] = useState<number | null>(null);

  const go = useCallback(
    (step: number) => setOpen((i) => (i === null ? i : (i + step + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  if (!clip && photos.length === 0) return null;
  const current = open === null ? null : photos[open];

  return (
    <section aria-labelledby="galeria-titulo" className="rounded-2xl border border-border/60 p-5 md:p-7">
      <h2 id="galeria-titulo" className="text-xl md:text-2xl font-light text-architectural">
        Galería
      </h2>

      {clip && (
        <figure className="mt-5">
          <video
            controls
            playsInline
            preload="none"
            poster={clip.poster && safeSrc(clip.poster) ? clip.poster : undefined}
            aria-label={clip.caption || `Recorrido en video: ${title}`}
            className="aspect-video w-full rounded-xl bg-muted object-cover"
          >
            <source src={clip.src} type="video/mp4" />
          </video>
          {clip.caption && <figcaption className="mt-2 text-xs text-muted-foreground">{clip.caption}</figcaption>}
        </figure>
      )}

      {photos.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
          {photos.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => setOpen(i)}
                className="group block w-full overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                aria-label={`Ampliar foto ${i + 1} de ${photos.length}: ${img.caption || img.alt}`}
              >
                <img
                  src={img.src}
                  alt={img.alt}
                  loading="lazy"
                  decoding="async"
                  width={848}
                  height={478}
                  className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-5xl gap-3 border-border/60 bg-background p-3 sm:rounded-2xl sm:p-4">
          <DialogTitle className="sr-only">{`Galería de ${title}`}</DialogTitle>
          <DialogDescription className="sr-only">Usá las flechas del teclado para recorrer las fotos.</DialogDescription>
          {current && (
            <>
              <div className="relative overflow-hidden rounded-xl bg-muted">
                <img src={current.src} alt={current.alt} className="max-h-[70vh] w-full object-contain" />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => go(-1)}
                      aria-label="Foto anterior"
                      className="absolute left-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => go(1)}
                      aria-label="Foto siguiente"
                      className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              <p className="flex items-center justify-between gap-3 text-sm text-muted-foreground" aria-live="polite">
                <span>{current.caption || current.alt}</span>
                <span className="tabular-nums">
                  {(open ?? 0) + 1} / {photos.length}
                </span>
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default OpportunityGallery;
