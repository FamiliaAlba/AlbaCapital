import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { fill, type Copy } from "../copy";
import { CATEGORIES, type SimulationResult, type SimulatorInput } from "../engine";
import { fmtCompact, fmtNum, fmtPct, fmtTonnes, fmtUsd, type SimLocale } from "../format";
import { lineName } from "../names";

// Paleta de gráficos: tonos del tema (negro/blanco) y un único acento verde para lo patrimonial y el indicador destacado.
const INK = "hsl(var(--foreground))";
const MID = "hsl(var(--foreground) / 0.6)";
const SOFT = "hsl(var(--foreground) / 0.3)";
const FAINT = "hsl(var(--foreground) / 0.14)";
const GREEN = "hsl(142 55% 45%)";

interface DashProps {
  input: SimulatorInput;
  result: SimulationResult;
  c: Copy;
  locale: SimLocale;
}

function Kpi({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-foreground/[0.03] to-transparent p-4 md:p-5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("mt-2 text-2xl font-light tabular-nums tracking-tight md:text-[1.7rem]", accent && "text-emerald-500")}>{value}</p>
      {sub && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{sub}</p>}
    </div>
  );
}

function ChartCard({ title, children, note, className }: { title: string; children: ReactNode; note?: string; className?: string }) {
  return (
    <figure className={cn("rounded-2xl border border-border/60 bg-card/60 p-4 md:p-5", className)}>
      <figcaption className="mb-3 text-sm font-medium">{title}</figcaption>
      <div role="img" aria-label={title}>
        {children}
      </div>
      {note && <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{note}</p>}
    </figure>
  );
}

const usdTooltip = (locale: SimLocale, label: (name: string) => string) =>
  function UsdRow(value: unknown, name: unknown) {
    return (
      <div className="flex w-full items-center justify-between gap-6">
        <span className="text-muted-foreground">{label(String(name))}</span>
        <span className="font-mono font-medium tabular-nums">{fmtUsd(Number(value), locale)}</span>
      </div>
    );
  };

// ---------------------------------------------------------------------------
// Gráficos
// ---------------------------------------------------------------------------

function IncomeByYearChart({ input, result, c, locale }: DashProps) {
  const data = result.base.years.map((y) => {
    const row: Record<string, number | string> = { name: `${c.table.year} ${y.year}`, net: y.netUsd, agricola: 0, ganadera: 0, monte: 0 };
    for (const l of y.byLine) {
      const line = input.lines.find((x) => x.id === l.lineId);
      if (line) row[line.category] = (row[line.category] as number) + l.grossUsd;
    }
    return row;
  });
  const cats = CATEGORIES.filter((k) => data.some((r) => (r[k] as number) > 0));
  const config = {
    agricola: { label: c.categories.agricola, color: INK },
    ganadera: { label: c.categories.ganadera, color: MID },
    monte: { label: c.categories.monte, color: SOFT },
    net: { label: c.table.net, color: GREEN },
  };
  const names: Record<string, string> = { agricola: c.categories.agricola, ganadera: c.categories.ganadera, monte: c.categories.monte, net: c.table.net };
  return (
    <ChartContainer config={config} className="aspect-[16/10] w-full">
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis tickFormatter={(v: number) => fmtCompact(v, locale)} tickLine={false} axisLine={false} width={46} />
        <ChartTooltip content={<ChartTooltipContent formatter={usdTooltip(locale, (n) => names[n] ?? n)} />} />
        {cats.map((k) => (
          <Bar key={k} dataKey={k} stackId="gross" fill={`var(--color-${k})`} maxBarSize={64} />
        ))}
        {result.hasExpenses && <Line dataKey="net" stroke="var(--color-net)" strokeWidth={2} dot={{ r: 3 }} type="monotone" />}
      </ComposedChart>
    </ChartContainer>
  );
}

function CumulativeChart({ result, c, locale }: DashProps) {
  const [cons, base, fav] = result.scenarios;
  const data = base.run.years.map((y, i) => ({
    name: `${c.table.year} ${y.year}`,
    conservative: cons.run.years[i].cumulativeGrossUsd,
    base: y.cumulativeGrossUsd,
    favorable: fav.run.years[i].cumulativeGrossUsd,
  }));
  const config = {
    conservative: { label: c.scenarioNames.conservative, color: MID },
    base: { label: c.scenarioNames.base, color: INK },
    favorable: { label: c.scenarioNames.favorable, color: SOFT },
  };
  return (
    <ChartContainer config={config} className="aspect-[16/10] w-full">
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis tickFormatter={(v: number) => fmtCompact(v, locale)} tickLine={false} axisLine={false} width={46} />
        <ChartTooltip content={<ChartTooltipContent formatter={usdTooltip(locale, (n) => c.scenarioNames[n as "base"] ?? n)} />} />
        <Line dataKey="conservative" stroke="var(--color-conservative)" strokeWidth={1.8} strokeDasharray="5 4" dot={{ r: 2.5 }} type="monotone" />
        <Line dataKey="base" stroke="var(--color-base)" strokeWidth={2.4} dot={{ r: 3 }} type="monotone" />
        <Line dataKey="favorable" stroke="var(--color-favorable)" strokeWidth={1.8} dot={{ r: 2.5 }} type="monotone" />
      </LineChart>
    </ChartContainer>
  );
}

function TerritoryChart({ result, c, locale }: DashProps) {
  const s = result.surface;
  const parts = [
    { key: "agricola", label: c.categories.agricola, value: s.agricola, color: INK, leased: s.leased.agricola },
    { key: "ganadera", label: c.categories.ganadera, value: s.ganadera, color: MID, leased: s.leased.ganadera },
    { key: "monte", label: c.categories.monte, value: s.monte, color: SOFT, leased: s.leased.monte },
    { key: "other", label: c.categories.other, value: s.other, color: FAINT, leased: 0 },
  ].filter((p) => p.value > 0);
  const config = Object.fromEntries(parts.map((p) => [p.key, { label: p.label, color: p.color }]));

  if (parts.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">{c.charts.noData}</p>;
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="relative mx-auto aspect-square w-full max-w-[220px]">
        <ChartContainer config={config} className="aspect-square h-full w-full">
          <PieChart>
            <ChartTooltip
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name) => (
                    <div className="flex w-full items-center justify-between gap-6">
                      <span className="text-muted-foreground">{String(name)}</span>
                      <span className="font-mono font-medium">{fmtNum(Number(value), locale, 1, 0)} ha</span>
                    </div>
                  )}
                />
              }
            />
            <Pie data={parts} dataKey="value" nameKey="label" innerRadius="64%" outerRadius="92%" stroke="hsl(var(--card))" strokeWidth={2} paddingAngle={1}>
              {parts.map((p) => (
                <Cell key={p.key} fill={p.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-light tabular-nums">{fmtNum(s.total, locale, 1, 0)}</span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{c.charts.hectares}</span>
        </div>
      </div>
      <ul className="space-y-2.5 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-start gap-3">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block">
                {p.label} · <span className="tabular-nums">{fmtNum(p.value, locale, 1, 0)} ha</span>
              </span>
              {p.key !== "other" && (
                <span className="block text-[11px] text-muted-foreground">
                  {c.charts.leased}: {fmtNum(p.leased, locale, 1, 0)} ha · {c.charts.available}: {fmtNum(Math.max(0, p.value - p.leased), locale, 1, 0)} ha
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ScenarioChart({ result, c, locale }: DashProps) {
  const shades = [MID, INK, SOFT];
  const data = result.scenarios.map((s, i) => ({
    key: s.key,
    name: c.scenarioNames[s.key],
    roi: s.run.totals.roiGrossAccumPct ?? 0,
    fill: shades[i],
  }));
  const config = { roi: { label: c.dash.roiAccum, color: INK } };
  return (
    <div className="space-y-4">
      <ChartContainer config={config} className="aspect-[16/8] w-full">
        <BarChart data={data} margin={{ top: 22, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tickFormatter={(v: number) => `${fmtNum(v, locale, 1, 0)}%`} tickLine={false} axisLine={false} width={46} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(value, _name, item) => (
                  <div className="flex w-full items-center justify-between gap-6">
                    <span className="text-muted-foreground">{String((item?.payload as { name?: string })?.name ?? "")}</span>
                    <span className="font-mono font-medium">{fmtPct(Number(value), locale)}</span>
                  </div>
                )}
              />
            }
          />
          <Bar dataKey="roi" maxBarSize={72} radius={[4, 4, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.key} fill={d.fill} />
            ))}
            <LabelList dataKey="roi" position="top" formatter={(v: number) => fmtPct(v, locale)} className="fill-foreground text-[11px]" />
          </Bar>
        </BarChart>
      </ChartContainer>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-xs">
          <caption className="sr-only">{c.charts.scenarios}</caption>
          <thead>
            <tr className="border-b border-border/60 text-[10px] uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">{c.dash.scenario}</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">{c.dash.priceChange}</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.gross}</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">{c.dash.roiAccum}</th>
              <th scope="col" className="py-2 text-right font-medium">{c.dash.roiAvg}</th>
            </tr>
          </thead>
          <tbody>
            {result.scenarios.map((s) => (
              <tr key={s.key} className="border-b border-border/40">
                <th scope="row" className="py-2 pr-3 font-medium">{c.scenarioNames[s.key]}</th>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtPct((s.priceFactor - 1) * 100, locale, 1)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(s.run.totals.grossUsd, locale)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtPct(s.run.totals.roiGrossAccumPct, locale)}</td>
                <td className="py-2 text-right tabular-nums">{fmtPct(s.run.totals.roiGrossAnnualAvgPct, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DistributionChart({ input, result, c, locale }: DashProps) {
  const data = result.byLine.map((l, i) => ({ name: lineName(input, i, c), share: l.sharePct }));
  const config = { share: { label: "%", color: INK } };
  if (data.every((d) => d.share === 0)) return <p className="py-10 text-center text-sm text-muted-foreground">{c.charts.noData}</p>;
  return (
    <ChartContainer config={config} className="w-full" style={{ aspectRatio: `16 / ${Math.max(4, data.length * 2.2)}` }}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 52, left: 0, bottom: 4 }}>
        <XAxis type="number" domain={[0, 100]} hide />
        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={104} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value, name, item) => (
                <div className="flex w-full items-center justify-between gap-6">
                  <span className="text-muted-foreground">{String((item?.payload as { name?: string })?.name ?? name)}</span>
                  <span className="font-mono font-medium">{fmtPct(Number(value), locale, 1)}</span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="share" fill="var(--color-share)" radius={4} barSize={18}>
          <LabelList dataKey="share" position="right" formatter={(v: number) => fmtPct(v, locale, 1)} className="fill-foreground text-[11px]" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

function WealthChart({ result, c, locale }: DashProps) {
  const w = result.wealth;
  const data = w.series.map((p) => ({
    name: `${c.table.year} ${p.year}`,
    rent: p.cumulativeNetRentUsd,
    appreciation: p.propertyValueUsd - w.initialValueUsd,
  }));
  const config = { rent: { label: c.charts.rentSeries, color: INK }, appreciation: { label: c.charts.appreciationSeries, color: GREEN } };
  const names: Record<string, string> = { rent: c.charts.rentSeries, appreciation: c.charts.appreciationSeries };
  return (
    <ChartContainer config={config} className="aspect-[16/8] w-full">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis tickFormatter={(v: number) => fmtCompact(v, locale)} tickLine={false} axisLine={false} width={46} />
        <ChartTooltip content={<ChartTooltipContent formatter={usdTooltip(locale, (n) => names[n] ?? n)} />} />
        <Bar dataKey="rent" stackId="w" fill="var(--color-rent)" maxBarSize={64} />
        <Bar dataKey="appreciation" stackId="w" fill="var(--color-appreciation)" maxBarSize={64} />
      </BarChart>
    </ChartContainer>
  );
}

// ---------------------------------------------------------------------------
// Tablero
// ---------------------------------------------------------------------------

export function Dashboard(props: DashProps) {
  const { result: r, c, locale } = props;
  const t = r.base.totals;
  const n = r.base.years.length;
  const lastRoi = r.base.years[n - 1]?.roiGrossPct ?? null;
  const w = r.wealth;

  return (
    <div className="space-y-5">
      <h2 className="sr-only">{c.dash.title}</h2>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3" aria-live="polite">
        <Kpi label={c.dash.capital} value={fmtUsd(r.capitalUsd, locale)} />
        <Kpi label={c.dash.valuePerHa} value={fmtUsd(r.valuePerHaUsd, locale)} />
        <Kpi label={c.dash.grossAnnual} value={fmtUsd(t.avgAnnualGrossUsd, locale)} sub={`${c.dash.production}: ${fmtTonnes(t.tonnesEq, locale)}`} />
        {r.hasExpenses && <Kpi label={c.dash.netAnnual} value={fmtUsd(t.avgAnnualNetUsd, locale)} sub={`${c.dash.accumulatedNet}: ${fmtUsd(t.netUsd, locale)}`} />}
        <Kpi label={c.dash.accumulated} value={fmtUsd(t.grossUsd, locale)} sub={c.dash.grossBasis} />
        <Kpi
          label={c.dash.roiAnnual}
          value={fmtPct(r.base.years[0]?.roiGrossPct, locale)}
          sub={n > 1 ? fill(c.dash.roiAnnualSub, { n, value: fmtPct(lastRoi, locale) }) : undefined}
        />
        <Kpi label={c.dash.roiAccum} value={fmtPct(t.roiGrossAccumPct, locale)} sub={r.hasExpenses ? `${c.dash.netBasis}: ${fmtPct(t.roiNetAccumPct, locale)}` : undefined} />
        <Kpi label={c.dash.roiAvg} value={fmtPct(t.roiGrossAnnualAvgPct, locale)} accent />
        <Kpi label={c.dash.monthly} value={fmtUsd(t.monthlyEquivalentGrossUsd, locale)} />
        <Kpi label={c.dash.evolution} value={fmtPct(t.firstToLastGrossPct, locale)} sub={n > 1 ? fill(c.dash.evolutionSub, { n }) : undefined} />
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {c.notes.monthlyNote} {c.notes.roiAvgNote}
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title={c.charts.byYear}>
          <IncomeByYearChart {...props} />
        </ChartCard>
        <ChartCard title={c.charts.cumulative}>
          <CumulativeChart {...props} />
        </ChartCard>
        <ChartCard title={c.charts.territory}>
          <TerritoryChart {...props} />
        </ChartCard>
        <ChartCard title={c.charts.distribution}>
          <DistributionChart {...props} />
        </ChartCard>
      </div>

      <ChartCard title={c.charts.scenarios} note={c.notes.scenarioNote}>
        <ScenarioChart {...props} />
      </ChartCard>

      {w.enabled && (
        <ChartCard title={c.charts.wealth} note={`${c.wealth.separate} ${w.rentBeyondContract ? c.notes.wealthBeyond : ""}`.trim()}>
          <WealthChart {...props} />
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-4 md:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">{c.wealth.projected}</dt>
              <dd className="mt-1 text-base font-medium tabular-nums">{fmtUsd(w.projectedValueUsd, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{c.wealth.appreciation}</dt>
              <dd className="mt-1 text-base font-medium tabular-nums text-emerald-500">{fmtUsd(w.appreciationUsd, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{c.wealth.rent}</dt>
              <dd className="mt-1 text-base font-medium tabular-nums">{fmtUsd(w.accumulatedNetRentUsd, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{c.wealth.combined}</dt>
              <dd className="mt-1 text-base font-medium tabular-nums">{fmtUsd(w.combinedUsd, locale)}</dd>
            </div>
            <div className="md:col-span-2">
              <dt className="text-xs text-muted-foreground">{c.wealth.totalReturn}</dt>
              <dd className="mt-1 text-base font-medium tabular-nums">{fmtPct(w.totalReturnPct, locale)}</dd>
              <dd className="text-[11px] text-muted-foreground">{c.wealth.totalReturnNote}</dd>
            </div>
          </dl>
        </ChartCard>
      )}

      <section className="rounded-2xl border border-border/60 bg-card/60 p-4 md:p-5">
        <h3 className="mb-3 text-sm font-medium">{c.charts.table}</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-xs">
            <caption className="sr-only">{c.charts.table}</caption>
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">{c.table.year}</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.production}</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.gross}</th>
                {r.hasExpenses && <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.expenses}</th>}
                {r.hasExpenses && <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.net}</th>}
                <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.perPeriod}</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">{c.table.roi}</th>
                <th scope="col" className="py-2 text-right font-medium">{c.table.change}</th>
              </tr>
            </thead>
            <tbody>
              {r.base.years.map((y) => (
                <tr key={y.year} className="border-b border-border/40">
                  <th scope="row" className="py-2 pr-3 font-medium">{y.year}</th>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtNum(y.tonnesEq, locale, 2)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(y.grossUsd, locale)}</td>
                  {r.hasExpenses && <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(y.expensesUsd, locale)}</td>}
                  {r.hasExpenses && <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(y.netUsd, locale)}</td>}
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(y.paymentPerPeriodUsd, locale)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmtPct(y.roiGrossPct, locale)}</td>
                  <td className="py-2 text-right tabular-nums">{fmtPct(y.yoyGrossPct, locale)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <th scope="row" className="py-2 pr-3">{c.table.total}</th>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtNum(t.tonnesEq, locale, 2)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(t.grossUsd, locale)}</td>
                {r.hasExpenses && <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(t.expensesUsd, locale)}</td>}
                {r.hasExpenses && <td className="py-2 pr-3 text-right tabular-nums">{fmtUsd(t.netUsd, locale)}</td>}
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3 text-right tabular-nums">{fmtPct(t.roiGrossAccumPct, locale)}</td>
                <td className="py-2 text-right tabular-nums">{fmtPct(t.firstToLastGrossPct, locale)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <p className="text-[11px] leading-relaxed text-muted-foreground">{c.notes.general}</p>
    </div>
  );
}
