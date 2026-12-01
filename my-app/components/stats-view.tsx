"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Area,
  Line,
  CartesianGrid,
  Legend,
} from "recharts";
import { forecastOutbreaks, type OutbreakForecast } from "@/lib/forecast";
import { parseDate, recordMatchesFilter, useOutbreakData, type OutbreakRecord } from "@/lib/outbreak-data";

interface StatsViewProps {
  startDate: Date | null;
  endDate: Date | null;
  status: string;
  setting: string;
  outbreakType: string;
  agent: string;
  /** Keys of the selected homes — empty means all homes */
  homes: string[];
}

const BAR_COLORS = [
  "#274490", "#6366f1", "#8b5cf6", "#ec4899",
  "#f59e0b", "#10b981", "#14b8a6", "#f97316",
  "#06b6d4", "#84cc16",
];

function countBy(
  records: OutbreakRecord[],
  key: (r: OutbreakRecord) => string
): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const r of records) {
    const k = key(r).trim() || "Unknown";
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

function groupByMonth(records: OutbreakRecord[]): { month: string; count: number }[] {
  const map = new Map<string, number>();
  for (const r of records) {
    const d = parseDate(r["Date Outbreak Began"]);
    if (!d) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));
}

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-5 flex flex-col gap-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-3xl font-bold tabular-nums ${accent ?? ""}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <h3 className="text-base font-semibold mb-3">{title}</h3>;
}

// ── Outbreaks-over-time forecast ─────────────────────────────────────────────

const FORECAST_COLOR = "#f59e0b";

interface TimelineRow {
  month: string;
  count?: number;
  /** Dashed forecast line — starts at the last complete month's actual count so it joins the series */
  forecast?: number;
  /** 80% prediction interval [low, high] */
  range?: [number, number];
  projected?: boolean;
  inProgress?: boolean;
}

function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-CA", { month: "short", year: "numeric" });
}

function TimelineTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: TimelineRow }> }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-md border bg-background px-3 py-2 text-xs shadow-sm space-y-0.5">
      <p className="font-medium">{formatMonth(row.month)}</p>
      {row.count !== undefined && (
        <p style={{ color: "#274490" }}>
          Outbreaks: {row.count}{row.inProgress ? " so far" : ""}
        </p>
      )}
      {row.projected && row.forecast !== undefined && (
        <p style={{ color: FORECAST_COLOR }}>
          {`Forecast: ${Math.round(row.forecast)}`}
          {row.range && ` (likely ${Math.round(row.range[0])}–${Math.round(row.range[1])})`}
        </p>
      )}
    </div>
  );
}

export function StatsView({ startDate, endDate, status, setting, outbreakType, agent, homes }: StatsViewProps) {
  const { records, loading, error } = useOutbreakData();
  const [mounted, setMounted] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  // undefined = still fitting, null = couldn't be fitted
  const [forecastResult, setForecastResult] = useState<OutbreakForecast | null | undefined>(undefined);

  useEffect(() => { setMounted(true); }, []);

  const filtered = useMemo(
    () => records.filter((r) => recordMatchesFilter(r, startDate, endDate, status, setting, outbreakType, agent, homes)),
    [records, startDate, endDate, status, setting, outbreakType, agent, homes]
  );

  const activeCount = useMemo(() => filtered.filter((r) => r.Active === "Y").length, [filtered]);
  const inactiveCount = filtered.length - activeCount;

  const avgDuration = useMemo(() => {
    const days = filtered
      .filter((r) => r["Date Declared Over"])
      .map((r) => {
        const a = parseDate(r["Date Outbreak Began"]);
        const b = parseDate(r["Date Declared Over"]);
        if (!a || !b) return null;
        return Math.round((b.getTime() - a.getTime()) / 86_400_000);
      })
      .filter((d): d is number => d !== null && d >= 0);
    return days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null;
  }, [filtered]);

  const byType = useMemo(() => countBy(filtered, (r) => r["Type of Outbreak"]), [filtered]);
  const bySetting = useMemo(() => countBy(filtered, (r) => r["Outbreak Setting"]), [filtered]);
  const byAgent = useMemo(
    () => countBy(filtered, (r) => r["Causative Agent-1"]).slice(0, 10),
    [filtered]
  );
  const byMonth = useMemo(() => groupByMonth(filtered), [filtered]);

  // The forecast learns from all past data: it follows the setting / type / agent / home filters but ignores the
  // date range and status (status describes today, so filtering on it would empty out the history).
  const trainingByMonth = useMemo(
    () => groupByMonth(records.filter((r) => recordMatchesFilter(r, null, null, "All", setting, outbreakType, agent, homes))),
    [records, setting, outbreakType, agent, homes]
  );

  // Extent of the whole dataset, and months with no records at all (reporting gaps rather than true zeros)
  const dataExtent = useMemo(() => {
    const all = groupByMonth(records);
    if (all.length === 0) return null;
    const present = new Set(all.map((m) => m.month));
    const gapMonths: string[] = [];
    const monthIndex = (month: string) => {
      const [y, m] = month.split("-").map(Number);
      return y * 12 + (m - 1);
    };
    const lastDataMonth = all[all.length - 1].month;
    for (let i = monthIndex(all[0].month); i < monthIndex(lastDataMonth); i++) {
      const key = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
      if (!present.has(key)) gapMonths.push(key);
    }
    return { lastDataMonth, gapMonths };
  }, [records]);

  useEffect(() => {
    if (!showForecast || !dataExtent) return;
    let cancelled = false;
    (async () => {
      setForecastResult(undefined);
      let result: OutbreakForecast | null = null;
      try {
        result = await forecastOutbreaks(trainingByMonth, dataExtent);
      } catch (err) {
        // leave as null — shown as "couldn't be fitted"
        console.error("Outbreak forecast failed:", err);
      }
      if (!cancelled) setForecastResult(result);
    })();
    return () => { cancelled = true; };
  }, [showForecast, trainingByMonth, dataExtent]);

  const forecast = showForecast ? forecastResult : null;

  // The forecast months only belong on the chart if the date filter lets the chart run up to the present
  const chartReachesPresent =
    !!dataExtent && (!endDate || endDate >= (parseDate(`${dataExtent.lastDataMonth}-01`) ?? endDate));

  // Monthly counts, plus the forecast months when the forecast is on
  const timeline = useMemo<TimelineRow[]>(() => {
    if (!forecast || !chartReachesPresent) return byMonth;
    const rows = new Map<string, TimelineRow>(byMonth.map((m) => [m.month, { ...m }]));

    const anchor = rows.get(forecast.trainedTo);
    if (anchor?.count !== undefined) {
      anchor.forecast = anchor.count;
      anchor.range = [anchor.count, anchor.count];
    }
    const { inProgress, nextMonth } = forecast;
    if (inProgress) {
      rows.set(inProgress.month, {
        count: 0,
        ...rows.get(inProgress.month),
        month: inProgress.month,
        forecast: inProgress.value,
        range: [inProgress.low, inProgress.high],
        projected: true,
        inProgress: true,
      });
    }
    rows.set(nextMonth.month, {
      month: nextMonth.month,
      forecast: nextMonth.value,
      range: [nextMonth.low, nextMonth.high],
      projected: true,
    });
    return Array.from(rows.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [byMonth, forecast, chartReachesPresent]);

  // Locations with multiple outbreaks
  const byLocation = useMemo(() => countBy(filtered, (r) => r["Institution Name"]), [filtered]);
  const locationsMultiple = useMemo(() => {
    const multi = byLocation.filter((l) => l.count > 1);
    return multi
      .map((l) => {
        const rec = filtered.find((r) => (r["Institution Name"] || "").trim() === l.name);
        return { name: l.name, count: l.count, address: rec ? rec["Institution Address"] : "" };
      })
      .slice(0, 20);
  }, [byLocation, filtered]);

  const statusPie = [
    { name: "Active", value: activeCount, color: "#22c55e" },
    { name: "Inactive", value: inactiveCount, color: "#ef4444" },
  ];

  const dateLabel =
    startDate || endDate
      ? `${startDate ? startDate.toLocaleDateString() : "Beginning"} → ${endDate ? endDate.toLocaleDateString() : "Now"}`
      : "All time";

  if (loading) {
    return (
      <div className="rounded-lg border p-12 flex items-center justify-center text-sm text-muted-foreground">
        Loading statistics...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border p-12 flex items-center justify-center text-sm text-red-500">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <SectionHeader title="Summary" />
          <span className="text-xs text-muted-foreground">{dateLabel}</span>
        </div>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label="Total Outbreaks" value={filtered.length} />
          <StatCard
            label="Active"
            value={activeCount}
            sub={filtered.length ? `${Math.round((activeCount / filtered.length) * 100)}% of total` : undefined}
            accent="text-green-600"
          />
          <StatCard
            label="Inactive"
            value={inactiveCount}
            sub={filtered.length ? `${Math.round((inactiveCount / filtered.length) * 100)}% of total` : undefined}
            accent="text-red-500"
          />
          <StatCard
            label="Avg Duration"
            value={avgDuration !== null ? `${avgDuration}d` : "—"}
            sub="for closed outbreaks"
          />
        </div>
      </div>

      {/* Active vs Inactive + By Type */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border p-5">
          <SectionHeader title="Active vs Inactive" />
          {mounted ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={statusPie}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="value"
                  labelLine={false}
                >
                  {statusPie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : null}
        </div>

        <div className="rounded-lg border p-5">
          <SectionHeader title="By Outbreak Type" />
          {mounted ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byType} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={100} />
                <Tooltip />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {byType.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : null}
        </div>
      </div>

      {/* By Setting */}
      <div className="rounded-lg border p-5">
        <SectionHeader title="Outbreaks by Setting" />
        {mounted ? (
          <ResponsiveContainer width="100%" height={Math.max(180, bySetting.length * 36)}>
            <BarChart data={bySetting} layout="vertical" margin={{ left: 8, right: 24 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={160} />
              <Tooltip />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {bySetting.map((_, i) => (
                  <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : null}
      </div>

      {/* Top Causative Agents */}
      <div className="rounded-lg border p-5">
        <SectionHeader title="Top Causative Agents" />
        {mounted ? (
          <ResponsiveContainer width="100%" height={Math.max(180, byAgent.length * 36)}>
            <BarChart data={byAgent} layout="vertical" margin={{ left: 8, right: 24 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={200} />
              <Tooltip />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {byAgent.map((_, i) => (
                  <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : null}
      </div>

      {/* Locations with multiple outbreaks */}
      <div className="rounded-lg border p-5">
        <SectionHeader title="Locations With Multiple Outbreaks" />
        {locationsMultiple.length ? (
          <ul className="list-none space-y-2">
            {locationsMultiple.map((loc) => (
              <li key={loc.name} className="flex items-start justify-between">
                <div>
                  <div className="font-medium">{loc.name}</div>
                  {loc.address && <div className="text-xs text-muted-foreground">{loc.address}</div>}
                </div>
                <div className="text-sm font-semibold">{loc.count}</div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-sm text-muted-foreground">No locations with multiple outbreaks in the selected range.</div>
        )}
      </div>

      {/* Outbreaks over time */}
      {byMonth.length > 1 && (
        <div className="rounded-lg border p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <SectionHeader title="Outbreaks Over Time" />
            <label className="flex items-center gap-1.5 mb-3 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showForecast}
                onChange={(e) => setShowForecast(e.target.checked)}
                className="h-3.5 w-3.5 rounded border border-border accent-primary cursor-pointer"
              />
              Forecast next month
            </label>
          </div>
          {mounted ? (
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={timeline} margin={{ left: 0, right: 16 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#274490" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#274490" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip content={TimelineTooltip} />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#274490"
                  strokeWidth={2}
                  fill="url(#areaGrad)"
                />
                {forecast && chartReachesPresent && (
                  <Area
                    type="linear"
                    dataKey="range"
                    stroke="none"
                    fill={FORECAST_COLOR}
                    fillOpacity={0.18}
                    isAnimationActive={false}
                    activeDot={false}
                  />
                )}
                {forecast && chartReachesPresent && (
                  <Line
                    type="linear"
                    dataKey="forecast"
                    stroke={FORECAST_COLOR}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    isAnimationActive={false}
                    activeDot={false}
                    // Mark only the forecast months — the line's first point is the last actual count
                    dot={({ cx, cy, index, payload }) =>
                      (payload as TimelineRow).projected && cx != null && cy != null ? (
                        <circle key={index} cx={cx} cy={cy} r={4} fill={FORECAST_COLOR} stroke="#fff" strokeWidth={1.5} />
                      ) : (
                        <g key={index} />
                      )
                    }
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : null}
          {showForecast && (
            forecast ? (
              <div className="mt-3 rounded-md border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground space-y-1">
                <p className="text-sm text-foreground">
                  Estimated outbreaks in <span className="font-medium">{formatMonth(forecast.nextMonth.month)}</span>:{" "}
                  <span className="font-semibold" style={{ color: FORECAST_COLOR }}>
                    {Math.round(forecast.nextMonth.value)}
                  </span>{" "}
                  <span className="text-xs text-muted-foreground">
                    {`(80% likely range ${Math.round(forecast.nextMonth.low)}–${Math.round(forecast.nextMonth.high)})`}
                  </span>
                </p>
                {forecast.inProgress && (
                  <p>
                    {`${formatMonth(forecast.inProgress.month)} is still in progress (${forecast.inProgress.countSoFar} so far) — the model expects about ${Math.round(forecast.inProgress.value)} for the full month, and doesn't train on it.`}
                  </p>
                )}
                <p>
                  {`Seasonal ARIMA, ${forecast.model}, fitted on all ${forecast.trainedOn} complete months of history (${formatMonth(forecast.trainedFrom)} – ${formatMonth(forecast.trainedTo)}).`}
                  {forecast.backtest &&
                    ` Making this same forecast at each of the last ${forecast.backtest.months} months, it was off by ${Math.round(forecast.backtest.mae)} outbreaks on average.`}
                </p>
                <p>
                  {"Follows the setting, type, agent and home filters; ignores the date range and status so it can learn from every past season."}
                  {forecast.imputedMonths.length > 0 &&
                    ` ${forecast.imputedMonths.map(formatMonth).join(", ")} ${forecast.imputedMonths.length === 1 ? "has" : "have"} no records in the source data and ${forecast.imputedMonths.length === 1 ? "is" : "are"} treated as a reporting gap.`}
                  {!chartReachesPresent && " The date range ends before the present, so the forecast isn't drawn on the chart."}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                {forecast === undefined
                  ? "Fitting seasonal model…"
                  : "Not enough history to fit a seasonal model for these filters — at least 3 years of monthly data are needed."}
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}
