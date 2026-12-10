/**
 * Scores every fare against its own history (same route, same travel month).
 * Until a route has enough history, the destination's typicalFare from config is the baseline.
 * Writes data/deals.json and data/insights.json.
 */
import { destinations, family, readJson, writeJson, median } from './lib.ts';
import type { Deal, DealsFile, DestInsight, FaresFile, HistoryFile, InsightsFile, Tier, Advice } from '../src/lib/types.ts';

const MIN_HISTORY_DAYS = 5;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function main() {
  const fam = family();
  const dests = destinations();
  const destMap = new Map(dests.map((d) => [d.code, d]));
  const fares = readJson<FaresFile | null>('data/fares.json', null);
  if (!fares) {
    console.warn('No data/fares.json yet - run fetch:flights or mock first.');
    return;
  }

  const histCache = new Map<string, HistoryFile>();
  const hist = (route: string) => {
    if (!histCache.has(route)) histCache.set(route, readJson<HistoryFile>(`data/history/${route}.json`, { route, points: [] }));
    return histCache.get(route)!;
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const runMedian = new Map<string, number>();
  for (const code of new Set(fares.fares.map((f) => f.dest))) runMedian.set(code, median(fares.fares.filter((f) => f.dest === code).map((f) => f.price)));
  const deals: Deal[] = fares.fares.filter((f) => f.depart > todayIso).map((f) => {
    const h = hist(`${f.origin}-${f.dest}`);
    const series = h.points.map((p) => p.months[f.month]).filter((v): v is number => typeof v === 'number');
    // Tracked places have no typicalFare yet: fall back to the median of this run's fares for them.
    const typical = destMap.get(f.dest)?.typicalFare || runMedian.get(f.dest) || f.price;
    const baseline = Math.round(series.length >= MIN_HISTORY_DAYS ? median(series) : typical);
    const pctBelow = (baseline - f.price) / baseline;

    // ~7 days ago for the same travel month
    const pts = h.points.filter((p) => typeof p.months[f.month] === 'number');
    const last = pts.at(-1);
    let trend7d: number | null = null;
    if (last && pts.length > 1) {
      const target = new Date(last.d).getTime() - 7 * 864e5;
      const ref = [...pts].reverse().find((p) => new Date(p.d).getTime() <= target) ?? pts[0];
      if (ref !== last) trend7d = (f.price - ref.months[f.month]) / ref.months[f.month];
    }

    const tier: Tier =
      pctBelow >= fam.stealThreshold ? 'steal' : pctBelow >= fam.dealThreshold ? 'deal' : pctBelow <= -0.2 ? 'high' : 'normal';

    let advice: Advice = 'typical';
    if (tier === 'steal' || tier === 'deal') advice = 'book';
    else if (trend7d !== null && trend7d > 0.08) advice = 'book'; // climbing fast
    else if (tier === 'high' || (trend7d !== null && trend7d < -0.05)) advice = 'watch';

    return { ...f, baseline, pctBelow: Math.round(pctBelow * 1000) / 1000, tier, trend7d: trend7d === null ? null : Math.round(trend7d * 1000) / 1000, advice };
  });

  deals.sort((a, b) => b.pctBelow - a.pctBelow);
  const dealsOut: DealsFile = { updatedAt: fares.updatedAt, source: fares.source, deals };
  writeJson('data/deals.json', dealsOut, false);

  const insights: Record<string, DestInsight> = {};
  for (const d of dests) {
    const mine = deals.filter((x) => x.dest === d.code);
    const best = [...mine].sort((a, b) => a.price - b.price)[0] ?? null;
    const bestByOrigin: Record<string, Deal> = {};
    for (const x of mine) if (!bestByOrigin[x.origin] || x.price < bestByOrigin[x.origin].price) bestByOrigin[x.origin] = x;

    const monthMap = new Map<string, Deal>();
    for (const x of mine) if (!monthMap.has(x.month) || x.price < monthMap.get(x.month)!.price) monthMap.set(x.month, x);
    const byMonth = [...monthMap.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((x) => ({ month: x.month, price: x.price, origin: x.origin, tier: x.tier }));
    const sorted = [...byMonth].sort((a, b) => a.price - b.price);

    // Which departure weekday tends to be cheapest (relative to that month's baseline)
    const wd = new Map<number, number[]>();
    for (const x of mine) {
      const day = new Date(x.depart + 'T12:00:00Z').getUTCDay();
      (wd.get(day) ?? wd.set(day, []).get(day)!).push(x.price / x.baseline);
    }
    const bestWd = [...wd.entries()].filter(([, v]) => v.length >= 2).sort((a, b) => median(a[1]) - median(b[1]))[0];

    insights[d.code] = {
      dest: d.code,
      best,
      bestByOrigin,
      byMonth,
      cheapestMonth: sorted[0]?.month ?? null,
      priciestMonth: sorted.at(-1)?.month ?? null,
      bestWeekday: bestWd ? WEEKDAYS[bestWd[0]] : null,
    };
  }
  const insightsOut: InsightsFile = { updatedAt: fares.updatedAt, destinations: insights };
  writeJson('data/insights.json', insightsOut);

  const counts = deals.reduce<Record<string, number>>((acc, x) => ((acc[x.tier] = (acc[x.tier] ?? 0) + 1), acc), {});
  console.log(`Scored ${deals.length} fares:`, counts);
}

main();
