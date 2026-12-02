import { useMemo, useState, type KeyboardEvent } from "react";
import { Calculator, ArrowUpRight, RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { COPY, fill } from "../copy";
import { createDefaultInput, SOY_SLIDER, TEST_ACQUISITION_USD, TEST_SOY_PRICE_USD_PER_TONNE } from "../defaults";
import { simulate, type Product, type SimulatorInput } from "../engine";
import { fmtPct, fmtUsd } from "../format";
import { withAcquisition, withGrain } from "../inputOps";
import { NumberField } from "./NumberField";
import { PremiumSlider } from "./PremiumSlider";

/** Granos que se pueden elegir en la calculadora. */
const CARD_GRAINS: readonly Product[] = ["soja", "maiz", "girasol"];

type GrainPrices = Record<string, number | null>;

const INITIAL_PRICES: GrainPrices = { soja: TEST_SOY_PRICE_USD_PER_TONNE, maiz: null, girasol: null };

interface RentCalculatorCardProps {
  className?: string;
  /** Si se informa, aparece el acceso al simulador completo con los valores actuales de la tarjeta. */
  onOpenFull?: (input: SimulatorInput) => void;
}

/** Paso del deslizante: una centésima del precio de referencia, en potencias de diez. */
function stepFor(reference: number): number {
  return Math.pow(10, Math.floor(Math.log10(Math.max(reference, 1e-6))) - 1);
}

/**
 * Calculadora compacta: el grano, su cotización y el valor de adquisición mueven los cuatro
 * indicadores principales del caso de prueba (Fraga, San Luis). Usa el mismo motor que el simulador completo.
 * La soja arranca con el dato de prueba; maíz y girasol esperan una cotización cargada (no se inventan valores).
 */
export function RentCalculatorCard({ className, onOpenFull }: RentCalculatorCardProps) {
  const { locale } = useI18n();
  const c = COPY[locale].card;
  const products = COPY[locale].products;
  const [grain, setGrain] = useState<Product>("soja");
  const [prices, setPrices] = useState<GrainPrices>(INITIAL_PRICES);
  // Precio que cargó la persona: el deslizante se mueve entre la mitad y una vez y media de ese valor.
  const [references, setReferences] = useState<GrainPrices>(INITIAL_PRICES);
  const [acquisition, setAcquisition] = useState(TEST_ACQUISITION_USD);

  const price = prices[grain] ?? null;
  const grainName = products[grain].toLowerCase();
  const isSoy = grain === "soja";
  const reference = references[grain] ?? 0;
  const slider = isSoy
    ? { min: SOY_SLIDER.min, max: SOY_SLIDER.max, step: SOY_SLIDER.step }
    : { min: reference * 0.5, max: reference * 1.5, step: stepFor(reference) };

  const input = useMemo(() => {
    const base = createDefaultInput();
    const priced = grain === "soja" && price === TEST_SOY_PRICE_USD_PER_TONNE ? base : withGrain(base, grain, price);
    return withAcquisition(priced, acquisition);
  }, [grain, price, acquisition]);
  const outcome = useMemo(() => simulate(input), [input]);
  const totals = outcome.valid ? outcome.result.base.totals : null;
  const years = input.years;

  const isDefault = isSoy && prices.soja === TEST_SOY_PRICE_USD_PER_TONNE && acquisition === TEST_ACQUISITION_USD && !prices.maiz && !prices.girasol;
  const acquisitionError = acquisition <= 0 ? c.invalid : undefined;
  const label = fill(c.priceLabel, { grain: grainName });

  const setPrice = (value: number | null, fromTyping: boolean) => {
    setPrices((p) => ({ ...p, [grain]: value }));
    if (fromTyping) setReferences((r) => ({ ...r, [grain]: value && value > 0 ? value : null }));
  };

  const reset = () => {
    setGrain("soja");
    setPrices(INITIAL_PRICES);
    setReferences(INITIAL_PRICES);
    setAcquisition(TEST_ACQUISITION_USD);
  };

  // Flechas izquierda y derecha cambian de grano, como en cualquier grupo de opciones.
  const onGrainKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = CARD_GRAINS.indexOf(grain);
    const next = CARD_GRAINS[(i + (e.key === "ArrowRight" ? 1 : CARD_GRAINS.length - 1)) % CARD_GRAINS.length];
    setGrain(next);
    requestAnimationFrame(() => e.currentTarget.querySelector<HTMLButtonElement>(`[data-grain="${next}"]`)?.focus());
  };

  const metrics: { label: string; value: string; accent?: boolean }[] = [
    { label: fill(c.totalRent, { years }), value: fmtUsd(totals?.grossUsd, locale) },
    { label: c.roiAccum, value: fmtPct(totals?.roiGrossAccumPct, locale) },
    { label: c.avgRent, value: fmtUsd(totals?.avgAnnualGrossUsd, locale) },
    { label: c.roiAvg, value: fmtPct(totals?.roiGrossAnnualAvgPct, locale), accent: true },
  ];

  return (
    <section
      id="simulador"
      aria-labelledby="rent-card-title"
      className={cn(
        "rounded-3xl border border-border/60 bg-card/80 p-6 shadow-elegant backdrop-blur-sm md:p-8",
        "scroll-mt-28",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="rent-card-title" className="text-minimal text-muted-foreground">
          {c.title}
        </h2>
        <Calculator className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{c.assumption}</p>

      <div
        role="radiogroup"
        aria-label={c.grain}
        onKeyDown={onGrainKey}
        className="mt-5 grid grid-cols-3 gap-1 rounded-full border border-border/70 bg-foreground/[0.04] p-1"
      >
        {CARD_GRAINS.map((g) => (
          <button
            key={g}
            type="button"
            role="radio"
            aria-checked={g === grain}
            tabIndex={g === grain ? 0 : -1}
            data-grain={g}
            onClick={() => setGrain(g)}
            className={cn(
              "h-9 rounded-full text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              g === grain ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {products[g]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{c.grainHint}</p>

      <div className="mt-6 flex items-center justify-between gap-4">
        <span id="rent-card-price-label" className="text-sm text-muted-foreground">
          {label}
        </span>
        <div className="flex items-center gap-1">
          <span className="text-lg font-semibold" aria-hidden="true">
            USD
          </span>
          <NumberField
            key={grain}
            label={<span className="sr-only">{label}</span>}
            value={price ?? 0}
            blank={price === null}
            placeholder="—"
            onCommit={(v) => setPrice(v > 0 ? v : null, true)}
            locale={locale}
            maxDigits={2}
            className="w-28"
            inputClassName="h-9 rounded-lg border-transparent bg-transparent px-2 text-right text-lg font-semibold hover:border-border/70"
          />
        </div>
      </div>
      <div className="mt-2">
        <PremiumSlider
          value={price ?? slider.min}
          min={slider.min}
          max={slider.max > slider.min ? slider.max : slider.min + 1}
          step={slider.step > 0 ? slider.step : 1}
          onChange={(v) => setPrice(Number(v.toFixed(4)), false)}
          label={label}
          valueText={price === null ? undefined : fmtUsd(price, locale, 2)}
          disabled={!isSoy && reference <= 0}
        />
      </div>
      {(isSoy || reference > 0) && (
        <div className="mt-2 flex justify-between text-sm text-muted-foreground">
          <span>{fmtUsd(slider.min, locale, isSoy ? 0 : 2)}</span>
          <span>{fmtUsd(slider.max, locale, isSoy ? 0 : 2)}</span>
        </div>
      )}
      {price === null && (
        <p role="status" className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {fill(c.noPrice, { grain: grainName })}
        </p>
      )}

      <NumberField
        className="mt-6"
        inputClassName="h-14 rounded-2xl text-lg"
        label={<span className="text-sm">{c.acquisition}</span>}
        value={acquisition}
        onCommit={setAcquisition}
        locale={locale}
        maxDigits={0}
        error={acquisitionError}
      />

      <div className="my-6 h-px bg-border/60" />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-6" aria-live="polite">
        {metrics.map((m) => (
          <div key={m.label}>
            <dt className="text-sm leading-snug text-muted-foreground">{m.label}</dt>
            <dd
              className={cn(
                "mt-1.5 text-2xl font-semibold tabular-nums tracking-tight md:text-[1.7rem]",
                m.accent && "text-emerald-500",
              )}
            >
              {m.value}
            </dd>
          </div>
        ))}
      </dl>

      <button
        type="button"
        onClick={reset}
        disabled={isDefault}
        className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border/70 text-sm font-medium transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {c.reset}
      </button>

      {onOpenFull && (
        <button
          type="button"
          onClick={() => onOpenFull(input)}
          className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {c.openFull}
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">{c.disclaimer}</p>
    </section>
  );
}
