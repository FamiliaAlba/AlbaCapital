import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Check, Copy, Mail, Megaphone, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n/types";
import { useIsSuperadmin } from "@/components/social/useIsSuperadmin";
import { shareLinks, shareUrl } from "@/lib/share";

const SocialPostEditor = lazy(() => import("@/components/social/SocialPostEditor"));

const COPY: Record<
  Locale,
  {
    button: string;
    title: string;
    linkLabel: string;
    copy: string;
    copied: string;
    copiedShort: string;
    failed: string;
    whatsapp: string;
    email: string;
    more: string;
    social: string;
    socialHint: string;
  }
> = {
  "es-AR": {
    button: "Compartir",
    title: "Compartir esta oportunidad",
    linkLabel: "Enlace de la ficha",
    copy: "Copiar enlace",
    copied: "Enlace copiado",
    copiedShort: "Copiado",
    failed: "No se pudo copiar. Seleccioná el enlace y copialo a mano.",
    whatsapp: "WhatsApp",
    email: "Correo",
    more: "Más opciones…",
    social: "Publicar en redes",
    socialHint: "Facebook e Instagram de Alba Capital",
  },
  "en-US": {
    button: "Share",
    title: "Share this opportunity",
    linkLabel: "Link to this page",
    copy: "Copy link",
    copied: "Link copied",
    copiedShort: "Copied",
    failed: "Could not copy. Select the link and copy it by hand.",
    whatsapp: "WhatsApp",
    email: "Email",
    more: "More options…",
    social: "Post to social media",
    socialHint: "Alba Capital on Facebook and Instagram",
  },
  "pt-BR": {
    button: "Compartilhar",
    title: "Compartilhar esta oportunidade",
    linkLabel: "Link da ficha",
    copy: "Copiar link",
    copied: "Link copiado",
    copiedShort: "Copiado",
    failed: "Não foi possível copiar. Selecione o link e copie manualmente.",
    whatsapp: "WhatsApp",
    email: "E-mail",
    more: "Mais opções…",
    social: "Publicar nas redes",
    socialHint: "Facebook e Instagram da Alba Capital",
  },
};

interface ShareButtonProps {
  slug: string;
  title: string;
  /** Si se indica, el equipo con rol superadmin ve “Publicar en redes” dentro del mismo menú. */
  opportunityId?: string;
  className?: string;
}

/**
 * Botón “Compartir” de una ficha: muestra el enlace directo para copiarlo, atajos a WhatsApp y
 * correo y, en los navegadores que lo ofrecen (celulares), la hoja de compartir del sistema.
 * Para superadmin suma “Publicar en redes” (Facebook e Instagram), que abre el editor de publicaciones.
 */
const ShareButton = ({ slug, title, opportunityId, className }: ShareButtonProps) => {
  const { locale } = useI18n();
  const c = COPY[locale];
  const [open, setOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const canPostToSocial = useIsSuperadmin() && Boolean(opportunityId);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();

  const url = shareUrl(window.location.origin, slug);
  const text = `${title} — Alba Capital`;
  const links = shareLinks(url, text);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flash = (next: "copied" | "failed") => {
    setStatus(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), 2500);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      flash("copied");
    } catch {
      // Sin permiso de portapapeles (o página sin https): se selecciona el enlace para copiarlo a mano.
      const input = inputRef.current;
      input?.focus();
      input?.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      flash(ok ? "copied" : "failed");
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: text, text, url });
      setOpen(false);
    } catch {
      /* la persona cerró la hoja de compartir */
    }
  };

  const itemClass =
    "inline-flex h-9 items-center justify-center gap-2 rounded-full border border-border/70 px-3 text-xs transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className={className}>
            <Share2 className="mr-2 h-4 w-4" aria-hidden="true" /> {c.button}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-3">
          <p className="text-sm font-medium">{c.title}</p>

          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              readOnly
              value={url}
              aria-label={c.linkLabel}
              onFocus={(e) => e.currentTarget.select()}
              className="h-9 min-w-0 flex-1 rounded-lg border border-border/70 bg-background/60 px-3 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="button" size="sm" onClick={copy} className="shrink-0">
              {status === "copied" ? (
                <Check className="mr-2 h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              {status === "copied" ? c.copiedShort : c.copy}
            </Button>
          </div>

          <p role="status" aria-live="polite" className="min-h-[1rem] text-[11px] text-muted-foreground">
            {status === "copied" ? c.copied : status === "failed" ? c.failed : ""}
          </p>

          <div className="flex flex-wrap gap-2">
            <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={itemClass}>
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> {c.whatsapp}
            </a>
            <a href={links.email} className={itemClass}>
              <Mail className="h-4 w-4" aria-hidden="true" /> {c.email}
            </a>
            {canNativeShare && (
              <button type="button" onClick={nativeShare} className={itemClass}>
                <Share2 className="h-4 w-4" aria-hidden="true" /> {c.more}
              </button>
            )}
          </div>

          {canPostToSocial && (
            <div className="border-t border-border/60 pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSocialOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{c.social}</span>
                  <span className="block text-[11px] text-muted-foreground">{c.socialHint}</span>
                </span>
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {canPostToSocial && socialOpen && opportunityId && (
        <Suspense fallback={null}>
          <SocialPostEditor opportunityId={opportunityId} open={socialOpen} onOpenChange={setSocialOpen} />
        </Suspense>
      )}
    </>
  );
};

export default ShareButton;
