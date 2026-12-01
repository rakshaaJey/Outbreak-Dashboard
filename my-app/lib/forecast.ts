// Seasonal ARIMA forecast of monthly outbreak counts.
//
// Model: SARIMA(1,0,1)(0,1,1)₁₂ fitted on log(1 + count). The seasonal difference (D=1, s=12)
// compares each month with the same month a year earlier, which is what captures the winter peaks;
// the log keeps forecasts non-negative and lets the uncertainty scale with the size of the peak.
// Of the specifications tried, this one had the lowest error in a rolling backtest on the Toronto data.

export interface MonthCount {
  /** "YYYY-MM" */
  month: string;
  count: number;
}

export interface ForecastPoint {
  /** "YYYY-MM" */
  month: string;
  value: number;
  /** 80% prediction interval */
  low: number;
  high: number;
}

export interface OutbreakForecast {
  model: string;
  /** Complete months the model was fitted on */
  trainedOn: number;
  trainedFrom: string;
  trainedTo: string;
  /** Months with no records in the whole dataset — treated as reporting gaps and filled in, not as true zeros */
  imputedMonths: string[];
  /** The in-progress month, if the latest month of data isn't over yet */
  inProgress: (ForecastPoint & { countSoFar: number }) | null;
  /** The month after the latest month of data */
  nextMonth: ForecastPoint;
  /** Mean absolute error of the same forecast made at each of the last `months` months; null if there's too little history */
  backtest: { mae: number; months: number } | null;
}

export interface ForecastOptions {
  /** Latest month that has any data in the whole dataset ("YYYY-MM") — the series runs up to here even if the filtered counts are 0 */
  lastDataMonth: string;
  /** Months with no records at all in the whole dataset */
  gapMonths?: Iterable<string>;
  today?: Date;
}

const MODEL = { p: 1, d: 0, q: 1, P: 0, D: 1, Q: 1, s: 12 };
const MODEL_NAME = "SARIMA(1,0,1)(0,1,1)₁₂";
const MIN_TRAINING_MONTHS = 36; // three full seasonal cycles
const BACKTEST_MONTHS = 24;
const Z_80 = 1.2816;

function toIndex(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + (m - 1);
}

function fromIndex(idx: number): string {
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

type Arima = typeof import("arima");

/** Fits the model on `series` and forecasts `horizon` months ahead. Throws if the fit doesn't converge to finite values. */
function fitAndPredict(ARIMA: Arima, series: number[], horizon: number) {
  const model = new ARIMA({ ...MODEL, verbose: false }).train(series.map((v) => Math.log1p(v)));
  try {
    const [pred, variance] = model.predict(horizon);
    return pred.map((mu, i) => {
      const sd = Math.sqrt(Math.max(0, variance[i]));
      const back = (v: number) => Math.max(0, Math.expm1(v));
      const point = { value: back(mu), low: back(mu - Z_80 * sd), high: back(mu + Z_80 * sd) };
      if (!Number.isFinite(point.value) || !Number.isFinite(point.high)) throw new Error("Model did not converge");
      return point;
    });
  } finally {
    model.destroy();
  }
}

/**
 * Forecasts the month after the latest data (and the in-progress month, if there is one).
 *
 * - Only complete months are trained on: if the latest month of data is the current calendar
 *   month it is still filling up, so it is forecast rather than fitted.
 * - Months absent from `byMonth` count as 0, except `gapMonths`, which are filled with the
 *   average of the same month in the neighbouring years.
 *
 * Resolves to null when there is too little history or the model can't be fitted.
 */
export async function forecastOutbreaks(
  byMonth: MonthCount[],
  { lastDataMonth, gapMonths = [], today = new Date() }: ForecastOptions,
): Promise<OutbreakForecast | null> {
  if (byMonth.length === 0) return null;

  const counts = new Map(byMonth.map((m) => [toIndex(m.month), m.count]));
  const firstIdx = Math.min(...counts.keys());
  const lastIdx = toIndex(lastDataMonth);

  const currentIdx = today.getFullYear() * 12 + today.getMonth();
  const lastIsInProgress = lastIdx === currentIdx;
  const lastCompleteIdx = lastIsInProgress ? lastIdx - 1 : lastIdx;

  const n = lastCompleteIdx - firstIdx + 1;
  if (n < MIN_TRAINING_MONTHS) return null;

  const series = Array.from({ length: n }, (_, i) => counts.get(firstIdx + i) ?? 0);

  const gaps = new Set(Array.from(gapMonths, toIndex));
  const imputedMonths: string[] = [];
  for (const g of gaps) {
    const i = g - firstIdx;
    if (i < 0 || i >= n) continue;
    const neighbours = [i - 12, i + 12].filter((j) => j >= 0 && j < n && !gaps.has(firstIdx + j));
    if (neighbours.length === 0) continue;
    series[i] = Math.round(neighbours.reduce((sum, j) => sum + series[j], 0) / neighbours.length);
    imputedMonths.push(fromIndex(g));
  }

  // Loaded on demand — the WASM build is only needed once the forecast is switched on
  const { loadArima } = await import("./arima-loader");
  const ARIMA = await loadArima();

  const horizon = lastIsInProgress ? 2 : 1;
  let points;
  try {
    points = fitAndPredict(ARIMA, series, horizon);
  } catch (err) {
    console.error("Seasonal ARIMA fit failed:", err);
    return null;
  }

  // Backtest: repeat the same-horizon forecast from each of the last N months and compare with what happened
  let backtest: OutbreakForecast["backtest"] = null;
  if (n - BACKTEST_MONTHS - horizon + 1 >= MIN_TRAINING_MONTHS) {
    let absError = 0;
    let done = 0;
    for (let target = n - BACKTEST_MONTHS; target < n; target++) {
      try {
        const p = fitAndPredict(ARIMA, series.slice(0, target - horizon + 1), horizon);
        absError += Math.abs(p[horizon - 1].value - series[target]);
        done++;
      } catch {
        // skip origins where the fit fails
      }
    }
    if (done > 0) backtest = { mae: absError / done, months: done };
  }

  const nextMonth = { month: fromIndex(lastIdx + 1), ...points[horizon - 1] };
  return {
    model: MODEL_NAME,
    trainedOn: n,
    trainedFrom: fromIndex(firstIdx),
    trainedTo: fromIndex(lastCompleteIdx),
    imputedMonths: imputedMonths.sort(),
    inProgress: lastIsInProgress
      ? { month: fromIndex(lastIdx), ...points[0], countSoFar: counts.get(lastIdx) ?? 0 }
      : null,
    nextMonth,
    backtest,
  };
}
