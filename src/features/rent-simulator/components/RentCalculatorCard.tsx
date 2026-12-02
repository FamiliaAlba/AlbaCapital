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
        "rounded-3xl border border-border/60 bg-card/80 p-4 shadow-elegant backdrop-blur-sm",
        "scroll-mt-28",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="rent-card-title" className="text-minimal text-muted-foreground">
          {c.title}
        </h2>
        <Calculator className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
      </div>

      <div
        role="radiogroup"
        aria-label={c.grain}
        onKeyDown={onGrainKey}
        className="mt-3 grid grid-cols-3 gap-1 rounded-full border border-border/70 bg-foreground/[0.04] p-0.5"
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
              "h-7 rounded-full text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              g === grain ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {products[g]}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <span id="rent-card-price-label" className="text-xs text-muted-foreground">
          {label}
        </span>
        <div className="flex items-center gap-1">
          <span className="text-base font-semibold" aria-hidden="true">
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
            className="w-20"
            inputClassName="h-8 rounded-lg border-transparent bg-transparent px-2 text-right text-base font-semibold hover:border-border/70"
          />
        </div>
      </div>
      <div className="mt-0.5">
        <PremiumSlider
          value={price ?? slider.min}
          min={slider.min}
          max={slider.max > slider.min ? slider.max : slider.min + 1}
          step={slider.step > 0 ? slider.step : 1}
          onChange={(v) => setPrice(Number(v.toFixed(4)), false)}
          label={label}
          valueText={price === null ? undefined : fmtUsd(price, locale, 2)}
          disabled={!isSoy && reference <= 0}
          slim
        />
      </div>
      {(isSoy || reference > 0) && (
        <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground">
          <span>{fmtUsd(slider.min, locale, isSoy ? 0 : 2)}</span>
          <span>{fmtUsd(slider.max, locale, isSoy ? 0 : 2)}</span>
        </div>
      )}
      {price === null && (
        <p role="status" className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
          {fill(c.noPrice, { grain: grainName })}
        </p>
      )}

      <NumberField
        className="mt-3"
        inline
        inputClassName="h-9 rounded-xl px-3 text-right text-sm"
        label={<span className="text-xs">{c.acquisition}</span>}
        value={acquisition}
        onCommit={setAcquisition}
        locale={locale}
        maxDigits={0}
        error={acquisitionError}
      />

      <div className="my-2.5 h-px bg-border/60" />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5" aria-live="polite">
        {metrics.map((m) => (
          <div key={m.label}>
            <dt className="text-xs leading-snug text-muted-foreground">{m.label}</dt>
            <dd
              className={cn(
                "mt-0.5 text-lg font-semibold tabular-nums tracking-tight",
                m.accent && "text-emerald-500",
              )}
            >
              {m.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          disabled={isDefault}
          aria-label={c.reset}
          title={c.reset}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        {onOpenFull && (
          <button
            type="button"
            onClick={() => onOpenFull(input)}
            className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-full bg-foreground text-xs font-medium text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {c.openFull}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        {c.assumption} {c.disclaimer}
      </p>
    </section>
  );
}
