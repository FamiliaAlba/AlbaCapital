import { useId, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { fill, type Copy } from "../copy";
import {
  CATEGORIES,
  CURRENCIES,
  MASS_UNITS,
  MAX_LINES,
  MAX_YEARS,
  MIN_YEARS,
  PERIODICITIES,
  PRODUCTS,
  UNITS,
  valueAtYear,
  type LeaseLine,
  type Product,
  type SimulatorInput,
} from "../engine";
import type { Flags } from "../flags";
import { fmtUsd, type SimLocale } from "../format";
import { lineName } from "../names";
import {
  addLine,
  removeLine,
  setCanonAllYears,
  setCanonYear,
  setExpensesFixed,
  setQuoteField,
  setQuotePrice,
  setYears,
  updateLine,
  usedProducts,
} from "../inputOps";
import { NumberField } from "./NumberField";
import { PremiumSlider } from "./PremiumSlider";
import { SelectField } from "./SelectField";

export type SetInput = (fn: (prev: SimulatorInput) => SimulatorInput) => void;

export interface PanelContext {
  input: SimulatorInput;
  setInput: SetInput;
  locale: SimLocale;
  c: Copy;
  flags: Flags;
}

export function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-border/60 bg-card/60 p-5 md:p-6", className)}>
      <h3 className="text-minimal text-muted-foreground">{title}</h3>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

const textInputClass =
  "h-11 w-full rounded-xl border border-border/70 bg-background/60 px-4 text-sm transition-colors focus-visible:border-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

// ---------------------------------------------------------------------------
// Datos de la inversión
// ---------------------------------------------------------------------------

export function InvestmentPanel({ input, setInput, locale, c, flags }: PanelContext) {
  const s = input.surface;
  const setSurface = (key: keyof SimulatorInput["surface"]) => (v: number) =>
    setInput((p) => ({ ...p, surface: { ...p.surface, [key]: v } }));
  const perHa = s.total > 0 ? input.acquisitionPriceUsd / s.total : null;
  const capital = input.acquisitionPriceUsd + input.acquisitionCostsUsd;

  return (
    <Panel title={c.sections.investment}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label={c.fields.acquisitionPrice}
          value={input.acquisitionPriceUsd}
          onCommit={(v) => setInput((p) => ({ ...p, acquisitionPriceUsd: v }))}
          locale={locale}
          maxDigits={2}
          invalid={flags.price}
        />
        <NumberField
          label={c.fields.acquisitionCosts}
          value={input.acquisitionCostsUsd}
          onCommit={(v) => setInput((p) => ({ ...p, acquisitionCostsUsd: v }))}
          locale={locale}
          maxDigits={2}
          invalid={flags.costs}
        />
        <NumberField label={c.fields.totalSurface} value={s.total} onCommit={setSurface("total")} locale={locale} suffix="ha" invalid={flags.surface} />
        <NumberField label={c.fields.agricolaSurface} value={s.agricola} onCommit={setSurface("agricola")} locale={locale} suffix="ha" invalid={flags.surface} />
        <NumberField label={c.fields.ganaderaSurface} value={s.ganadera} onCommit={setSurface("ganadera")} locale={locale} suffix="ha" invalid={flags.surface} />
        <NumberField label={c.fields.monteSurface} value={s.monte} onCommit={setSurface("monte")} locale={locale} suffix="ha" invalid={flags.surface} />
      </div>
      <p className="text-[11px] text-muted-foreground">{c.notes.surfaceCheck}</p>
      <dl className="grid grid-cols-2 gap-4 border-t border-border/60 pt-4">
        <div>
          <dt className="text-xs text-muted-foreground">{c.fields.valuePerHa}</dt>
          <dd className="mt-1 text-lg font-medium tabular-nums">{fmtUsd(perHa, locale)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{c.fields.capital}</dt>
          <dd className="mt-1 text-lg font-medium tabular-nums">{fmtUsd(capital, locale)}</dd>
        </div>
      </dl>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Condiciones de arrendamiento
// ---------------------------------------------------------------------------

function LineCard({ line, index, ctx }: { line: LeaseLine; index: number; ctx: PanelContext }) {
  const { input, setInput, locale, c, flags } = ctx;
  const unitShort = c.unitsShort[line.unit];
  const physical = line.unit !== "usd_ha";
  const name = lineName(input, index, c);

  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-background/40 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-medium">{name}</p>
        <button
          type="button"
          onClick={() => setInput((p) => removeLine(p, line.id))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${c.fields.removeLine}: ${name}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs text-muted-foreground" htmlFor={`${line.id}-label`}>
            {c.fields.lineLabel}
          </label>
          <input
            id={`${line.id}-label`}
            type="text"
            maxLength={40}
            value={line.label}
            placeholder={lineName(input, index, c)}
            onChange={(e) => setInput((p) => updateLine(p, line.id, { label: e.target.value }))}
            className={textInputClass}
          />
        </div>
        <SelectField
          label={c.fields.lineCategory}
          value={line.category}
          onChange={(category) => setInput((p) => updateLine(p, line.id, { category }))}
          options={CATEGORIES.map((k) => ({ value: k, label: c.categories[k] }))}
        />
        <NumberField
          label={c.fields.lineHectares}
          value={line.hectares}
          onCommit={(hectares) => setInput((p) => updateLine(p, line.id, { hectares }))}
          locale={locale}
          suffix="ha"
          invalid={flags.hectares.has(line.id)}
        />
        <SelectField
          label={c.fields.lineUnit}
          value={line.unit}
          onChange={(unit) => setInput((p) => updateLine(p, line.id, { unit }))}
          options={UNITS.map((u) => ({ value: u, label: c.units[u] }))}
        />
        <SelectField
          label={c.fields.lineProduct}
          value={line.product}
          disabled={!physical}
          onChange={(product) => setInput((p) => updateLine(p, line.id, { product }))}
          options={PRODUCTS.map((k) => ({ value: k, label: c.products[k] }))}
          className="sm:col-span-2"
        />
        {!physical && <p className="text-[11px] text-muted-foreground sm:col-span-2">{c.notes.quoteUsdHa}</p>}
      </div>

      <div>
        <p className="text-xs text-muted-foreground">{fill(c.fields.canonHint, { unit: unitShort })}</p>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: input.years }, (_, y) => (
            <NumberField
              key={y}
              label={fill(c.fields.canonYear, { n: y + 1 })}
              value={valueAtYear(line.canonByYear, y)}
              onCommit={(v) => setInput((p) => setCanonYear(p, line.id, y, v))}
              locale={locale}
              suffix={unitShort}
              invalid={flags.canon.has(line.id)}
            />
          ))}
        </div>
        {input.years > 1 && (
          <button
            type="button"
            onClick={() => setInput((p) => setCanonAllYears(p, line.id, valueAtYear(line.canonByYear, 0)))}
            className="mt-3 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {c.fields.repeatYear1}
          </button>
        )}
      </div>
    </div>
  );
}

export function LeasePanel(ctx: PanelContext) {
  const { input, setInput, c } = ctx;
  return (
    <Panel title={c.sections.lease}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span id="sim-years-label" className="text-xs text-muted-foreground">
              {c.fields.years}
            </span>
            <output className={cn("text-sm font-medium tabular-nums", ctx.flags.years && "text-destructive")}>{input.years}</output>
          </div>
          <PremiumSlider
            compact
            value={input.years}
            min={MIN_YEARS}
            max={MAX_YEARS}
            step={1}
            onChange={(v) => setInput((p) => setYears(p, v))}
            label={c.fields.years}
            valueText={String(input.years)}
          />
        </div>
        <SelectField
          label={c.fields.periodicity}
          value={input.periodicity}
          onChange={(periodicity) => setInput((p) => ({ ...p, periodicity }))}
          options={PERIODICITIES.map((k) => ({ value: k, label: c.periodicities[k] }))}
        />
      </div>

      {input.lines.map((line, i) => (
        <LineCard key={line.id} line={line} index={i} ctx={ctx} />
      ))}

      <button
        type="button"
        onClick={() => setInput((p) => addLine(p))}
        disabled={input.lines.length >= MAX_LINES}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted-foreground transition-colors hover:border-foreground/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {c.fields.addLine}
      </button>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Cotizaciones de mercado
// ---------------------------------------------------------------------------

/** Paso del control deslizante: un 0,5 % aproximado del precio de referencia, en potencias de diez. */
function sliderStep(ref: number): number {
  return Math.pow(10, Math.floor(Math.log10(Math.max(ref, 1e-6))) - 1);
}

function QuoteCard({ product, ctx }: { product: Product; ctx: PanelContext }) {
  const { input, setInput, locale, c, flags } = ctx;
  const quote = input.quotes[product];
  const prices = quote?.priceByYear ?? [];
  const first = prices[0] ?? 0;
  const [perYear, setPerYear] = useState(() => prices.some((p) => p !== prices[0]));
  // El deslizante se mueve entre la mitad y una vez y media el precio que la persona cargó:
  // no hay rangos de mercado inventados.
  const [reference, setReference] = useState(first);
  if (!quote) return null;

  const users = input.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.unit !== "usd_ha" && l.product === product).map(({ i }) => lineName(input, i, c));
  const bad = flags.quotes.has(product);
  const priceLabel = `${c.fields.quotePrice} · ${quote.currency} ${c.priceUnits[quote.priceUnit]}`;
  const sliderMin = reference * 0.5;
  const sliderMax = reference * 1.5;

  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-background/40 p-4">
      <div>
        <p className="text-sm font-medium">{c.products[product]}</p>
        <p className="text-[11px] text-muted-foreground">{fill(c.fields.usedByLines, { lines: users.join(", ") })}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={c.fields.currency}
          value={quote.currency}
          onChange={(currency) => setInput((p) => setQuoteField(p, product, { currency }))}
          options={CURRENCIES.map((k) => ({ value: k, label: c.currencies[k] }))}
        />
        <SelectField
          label={c.fields.priceUnit}
          value={quote.priceUnit}
          onChange={(priceUnit) => setInput((p) => setQuoteField(p, product, { priceUnit }))}
          options={MASS_UNITS.map((u) => ({ value: u, label: c.priceUnits[u] }))}
        />
      </div>

      <ToggleRow
        label={c.fields.perYearQuotes}
        checked={perYear}
        onChange={(on) => {
          setPerYear(on);
          if (!on) setInput((p) => setQuotePrice(p, product, first));
        }}
      />

      {perYear ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: input.years }, (_, y) => (
            <NumberField
              key={y}
              label={fill(c.fields.quoteYear, { n: y + 1 })}
              value={valueAtYear(prices, y)}
              onCommit={(v) => setInput((p) => setQuotePrice(p, product, v, y))}
              locale={locale}
              invalid={bad}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <NumberField
            label={priceLabel}
            value={first}
            onCommit={(v) => {
              setInput((p) => setQuotePrice(p, product, v));
              if (v > 0) setReference(v);
            }}
            locale={locale}
            invalid={bad}
          />
          <PremiumSlider
            compact
            value={first}
            min={sliderMin > 0 ? sliderMin : 0}
            max={sliderMax > 0 ? sliderMax : 1}
            step={sliderStep(reference)}
            disabled={reference <= 0}
            onChange={(v) => setInput((p) => setQuotePrice(p, product, Number(v.toFixed(4))))}
            label={priceLabel}
            valueText={String(first)}
          />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs text-muted-foreground" htmlFor={`${product}-asof`}>
            {c.fields.quoteDate}
          </label>
          <input
            id={`${product}-asof`}
            type="date"
            value={quote.asOf ?? ""}
            onChange={(e) => setInput((p) => setQuoteField(p, product, { asOf: e.target.value || undefined }))}
            className={textInputClass}
          />
        </div>
        <div className="space-y-1.5">
          <span className="block text-xs text-muted-foreground">{c.fields.quoteSource}</span>
          <p className="flex h-11 items-center rounded-xl border border-border/40 px-4 text-sm text-muted-foreground">
            {quote.source === "test"
              ? c.fields.sourceTest
              : quote.source === "feed"
                ? `${c.fields.sourceFeed}${quote.sourceName ? ` · ${quote.sourceName}` : ""}`
                : c.fields.sourceManual}
          </p>
        </div>
      </div>
    </div>
  );
}

export function QuotesPanel(ctx: PanelContext) {
  const { input, setInput, locale, c, flags } = ctx;
  const products = usedProducts(input);
  const needsFx = products.some((p) => input.quotes[p]?.currency === "ARS");

  return (
    <Panel title={c.sections.quotes}>
      {products.length === 0 && <p className="text-sm text-muted-foreground">{c.notes.quoteUsdHa}</p>}
      {products.map((p) => (
        <QuoteCard key={p} product={p} ctx={ctx} />
      ))}
      {needsFx && (
        <NumberField
          label={c.fields.fx}
          value={input.fxRate}
          onCommit={(v) => setInput((p) => ({ ...p, fxRate: v }))}
          locale={locale}
          invalid={flags.fx}
        />
      )}
      <p className="text-[11px] leading-relaxed text-muted-foreground">{c.notes.noFeed}</p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Gastos, escenarios y proyección patrimonial
// ---------------------------------------------------------------------------

export function ExpensesPanel({ input, setInput, locale, c, flags }: PanelContext) {
  return (
    <Panel title={c.sections.expenses}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label={c.fields.expensesFixed}
          value={input.expenses.fixedUsdByYear[0] ?? 0}
          onCommit={(v) => setInput((p) => setExpensesFixed(p, v))}
          locale={locale}
          invalid={flags.expenses}
        />
        <NumberField
          label={c.fields.expensesPct}
          value={input.expenses.pctOfGross}
          onCommit={(v) => setInput((p) => ({ ...p, expenses: { ...p.expenses, pctOfGross: v } }))}
          locale={locale}
          suffix="%"
          invalid={flags.expenses}
        />
      </div>
    </Panel>
  );
}

export function ScenariosPanel({ input, setInput, locale, c, flags }: PanelContext) {
  return (
    <Panel title={c.sections.scenarios}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label={c.fields.conservativeDrop}
          value={input.scenarios.conservativeDropPct}
          onCommit={(v) => setInput((p) => ({ ...p, scenarios: { ...p.scenarios, conservativeDropPct: v } }))}
          locale={locale}
          suffix="%"
          invalid={flags.scenario}
        />
        <NumberField
          label={c.fields.favorableRise}
          value={input.scenarios.favorableRisePct}
          onCommit={(v) => setInput((p) => ({ ...p, scenarios: { ...p.scenarios, favorableRisePct: v } }))}
          locale={locale}
          suffix="%"
          invalid={flags.scenario}
        />
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{c.notes.scenarioNote}</p>
    </Panel>
  );
}

export function WealthPanel({ input, setInput, locale, c, flags }: PanelContext) {
  const a = input.appreciation;
  return (
    <Panel title={c.sections.wealth}>
      <ToggleRow
        label={c.fields.wealthEnable}
        checked={a.enabled}
        onChange={(enabled) => setInput((p) => ({ ...p, appreciation: { ...p.appreciation, enabled } }))}
      />
      {a.enabled && (
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label={c.fields.wealthAnnual}
            value={a.annualPct}
            onCommit={(v) => setInput((p) => ({ ...p, appreciation: { ...p.appreciation, annualPct: v } }))}
            locale={locale}
            suffix="%"
            invalid={flags.appreciation}
          />
          <NumberField
            label={c.fields.wealthHorizon}
            value={a.horizonYears}
            onCommit={(v) => setInput((p) => ({ ...p, appreciation: { ...p.appreciation, horizonYears: v } }))}
            locale={locale}
            maxDigits={0}
            invalid={flags.appreciation}
          />
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-muted-foreground">{c.notes.wealthDefault}</p>
    </Panel>
  );
}
