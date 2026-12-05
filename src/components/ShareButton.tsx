import { useEffect, useRef, useState } from "react";
import { Check, Copy, Mail, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n/types";
import { fichaUrl, shareLinks } from "@/lib/share";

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
  },
};

interface ShareButtonProps {
  slug: string;
  title: string;
  className?: string;
}

/**
 * Botón “Compartir” de una ficha: muestra el enlace directo para copiarlo, atajos a WhatsApp y
 * correo y, en los navegadores que lo ofrecen (celulares), la hoja de compartir del sistema.
 */
const ShareButton = ({ slug, title, className }: ShareButtonProps) => {
  const { locale } = useI18n();
  const c = COPY[locale];
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();

  const url = fichaUrl(window.location.origin, slug);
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
      </PopoverContent>
    </Popover>
  );
};

export default ShareButton;
