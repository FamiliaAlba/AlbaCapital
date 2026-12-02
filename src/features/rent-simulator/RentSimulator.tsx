import { useMemo, useState, type ReactNode } from "react";
import { FileDown, FileText, Link2, Printer, RotateCcw, TriangleAlert } from "lucide-react";
import albaLogoBlack from "@/assets/alba-logo-black.webp";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { COPY } from "./copy";
import { Dashboard } from "./components/Dashboard";
import {
  ExpensesPanel,
  InvestmentPanel,
  LeasePanel,
  QuotesPanel,
  ScenariosPanel,
  WealthPanel,
  type PanelContext,
} from "./components/panels";
import type { SimulatorInput } from "./engine";
import { buildCsv, buildReportHtml, reportFileTitle } from "./exports";
import { flagIssues, uniqueMessages } from "./flags";
import { fmtPct, fmtUsd, localIsoDate } from "./format";
import { downloadText, printHtml } from "./print";
import { buildShareUrl } from "./shareState";
import { useRentSimulator } from "./useRentSimulator";

interface RentSimulatorProps {
  /** Parte de estos datos en lugar del caso de prueba. */
  initialInput?: SimulatorInput;
  className?: string;
}

function ActionButton({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-border/70 px-3.5 text-xs font-medium transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden="true" className="[&_svg]:h-3.5 [&_svg]:w-3.5">
        {icon}
      </span>
      {label}
    </button>
  );
}

/**
 * Simulador de rentabilidad rural completo. Es un componente autónomo: no depende de la ubicación
 * en la que se muestre (ficha de inmueble, panel de inversores, presentación o herramienta propia).
 */
export default function RentSimulator({ initialInput, className }: RentSimulatorProps) {
  const { locale } = useI18n();
  const c = COPY[locale];
  const { toast } = useToast();
  const { input, setInput, outcome, reset } = useRentSimulator(initialInput);
  // Al restablecer se vuelven a montar los campos para que muestren los valores originales.
  const [nonce, setNonce] = useState(0);

  const flags = useMemo(() => flagIssues(outcome.issues, input), [outcome.issues, input]);
  const ctx: PanelContext = { input, setInput, locale, c, flags };
  const errors = uniqueMessages(outcome.issues, c, locale, "error");
  const warnings = uniqueMessages(outcome.issues, c, locale, "warning");
  const result = outcome.valid ? outcome.result : null;
  const totals = result?.base.totals ?? null;

  const logoUrl = () => new URL(albaLogoBlack, window.location.href).href;

  const share = async () => {
    const url = buildShareUrl(input, window.location.href);
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: c.actions.shareCopied });
    } catch {
      toast({ title: c.actions.shareFailed, description: url, variant: "destructive" });
    }
  };

  const exportCsv = () => {
    if (!result) return;
    const now = new Date();
    downloadText(`alba-capital-simulacion-${localIsoDate(now)}.csv`, buildCsv(input, result, locale, now), "text/csv;charset=utf-8");
  };

  const exportReport = async (mode: "full" | "summary") => {
    if (!result) return;
    const now = new Date();
    if (mode === "full") toast({ title: c.actions.pdfHint });
    const ok = await printHtml(buildReportHtml({ input, result, locale, now, mode, logoUrl: logoUrl() }), reportFileTitle(locale, now));
    if (!ok) toast({ title: c.actions.popupBlocked, variant: "destructive" });
  };

  const restore = () => {
    reset();
    setNonce((n) => n + 1);
  };

  return (
    <div className={cn("w-full", className)}>
      <header className="z-10 border-b border-border/60 bg-background/90 px-5 py-4 pr-14 backdrop-blur md:sticky md:top-0 md:px-8 md:pr-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-minimal text-muted-foreground">{c.eyebrow}</p>
            <h2 className="mt-1 text-xl font-light text-architectural md:text-2xl">{c.title}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton icon={<Link2 />} label={c.actions.share} onClick={share} />
            <ActionButton icon={<FileDown />} label={c.actions.csv} onClick={exportCsv} disabled={!result} />
            <ActionButton icon={<FileText />} label={c.actions.pdf} onClick={() => exportReport("full")} disabled={!result} />
            <ActionButton icon={<Printer />} label={c.actions.print} onClick={() => exportReport("summary")} disabled={!result} />
            <ActionButton icon={<RotateCcw />} label={c.actions.reset} onClick={restore} />
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-4" aria-live="polite">
          {[
            { label: c.dash.accumulated, value: fmtUsd(totals?.grossUsd, locale) },
            { label: c.dash.roiAccum, value: fmtPct(totals?.roiGrossAccumPct, locale) },
            { label: c.dash.roiAvg, value: fmtPct(totals?.roiGrossAnnualAvgPct, locale), accent: true },
            { label: c.dash.monthly, value: fmtUsd(totals?.monthlyEquivalentGrossUsd, locale) },
          ].map((m) => (
            <div key={m.label}>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{m.label}</dt>
              <dd className={cn("text-base font-medium tabular-nums md:text-lg", m.accent && "text-emerald-500")}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-6 px-5 py-6 md:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div key={nonce} className="space-y-5">
          <p className="text-sm leading-relaxed text-muted-foreground">{c.intro}</p>
          <InvestmentPanel {...ctx} />
          <LeasePanel {...ctx} />
          <QuotesPanel {...ctx} />
          <ExpensesPanel {...ctx} />
          <ScenariosPanel {...ctx} />
          <WealthPanel {...ctx} />
        </div>

        <div className="min-w-0 space-y-5">
          {errors.length > 0 && (
            <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-5">
              <p className="flex items-center gap-2 font-medium">
                <TriangleAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
                {c.issuesTitle}
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {errors.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {warnings.length > 0 && (
            <div role="status" className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm">
              {warnings.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </div>
          )}
          {result && <Dashboard input={input} result={result} c={c} locale={locale} />}
        </div>
      </div>

      {/* En el celular el encabezado no queda fijo: esta barra mantiene a la vista los indicadores principales. */}
      <div className="sticky bottom-0 z-10 border-t border-border/60 bg-background/95 px-5 py-2.5 backdrop-blur md:hidden" aria-hidden="true">
        <dl className="grid grid-cols-3 gap-3">
          {[
            { label: c.dash.accumulated, value: fmtUsd(totals?.grossUsd, locale) },
            { label: c.dash.roiAccum, value: fmtPct(totals?.roiGrossAccumPct, locale) },
            { label: c.dash.roiAvg, value: fmtPct(totals?.roiGrossAnnualAvgPct, locale), accent: true },
          ].map((m) => (
            <div key={m.label} className="min-w-0">
              <dt className="truncate text-[9px] uppercase tracking-wider text-muted-foreground">{m.label}</dt>
              <dd className={cn("text-sm font-medium tabular-nums", m.accent && "text-emerald-500")}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
