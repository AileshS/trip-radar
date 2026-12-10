/**
 * "Where should we go?" - ranks destinations for each upcoming month by
 *   price vs typical (50%) + weather fit for the trip type (35%) + school-break overlap (15%),
 * and matches US long weekends to the cheapest fares that month.
 * Writes data/recommendations.json.
 */
import { destinations, family, readJson, writeJson, upcomingMonths } from './lib.ts';
import type { DealsFile, DestInfo, Destination, Holiday, Pick, RecommendationsFile, Deal } from '../src/lib/types.ts';

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** 0..1, how pleasant the month's weather is for this kind of place. */
function weatherScore(d: Destination, info: DestInfo | null, month: number): { s: number; note: string | null } {
  const c = info?.climate.find((x) => x.m === month);
  if (!c) return { s: 0.5, note: null };
  const isBeach = d.tags.includes('beach');
  const [lo, hi] = isBeach ? [78, 90] : [58, 82];
  let s = c.hi < lo ? Math.max(0, 1 - (lo - c.hi) / 20) : c.hi > hi ? Math.max(0, 1 - (c.hi - hi) / 12) : 1;
  // Ski bonus for mountain places in winter.
  if (d.tags.includes('mountains') && !isBeach && c.hi < 45) s = Math.max(s, 0.75);
  s -= Math.max(0, c.rainDays - 8) * 0.03;
  s = Math.max(0, Math.min(1, s));
  const note =
    s >= 0.8 ? `Great weather: ~${c.hi}°F highs, ${c.rainDays} rainy days` : s <= 0.35 ? `Weather risk: ~${c.hi}°F highs, ${c.rainDays} rainy days` : `~${c.hi}°F highs`;
  return { s, note };
}

function overlapsBreak(month: string, breaks: { name: string; start: string; end: string }[]) {
  return breaks.find((b) => b.start.slice(0, 7) <= month && b.end.slice(0, 7) >= month) ?? null;
}

function toPick(x: Deal, score: number, reasons: string[]): Pick {
  return { dest: x.dest, score: Math.round(score * 100), price: x.price, origin: x.origin, depart: x.depart, ret: x.ret, tier: x.tier, reasons };
}

function main() {
  const fam = family();
  const dests = destinations();
  const deals = readJson<DealsFile | null>('data/deals.json', null);
  if (!deals) return console.warn('No data/deals.json - run score first.');
  const holidays = readJson<Holiday[]>('data/holidays.json', []);
  const infos = new Map(dests.map((d) => [d.code, readJson<DestInfo | null>(`data/destinations/${d.code}.json`, null)]));

  const cheapest = new Map<string, Deal>(); // dest|month -> cheapest across origins
  for (const x of deals.deals) {
    const k = `${x.dest}|${x.month}`;
    if (!cheapest.has(k) || x.price < cheapest.get(k)!.price) cheapest.set(k, x);
  }

  const months = upcomingMonths(fam.monthsAhead).map((month) => {
    const m = Number(month.slice(5, 7));
    const brk = overlapsBreak(month, fam.schoolBreaks);
    const picks: Pick[] = [];
    for (const d of dests) {
      const x = cheapest.get(`${d.code}|${month}`);
      if (!x) continue;
      const priceS = Math.max(0, Math.min(1, 0.5 + x.pctBelow * 1.6));
      const w = weatherScore(d, infos.get(d.code) ?? null, m);
      const score = 0.5 * priceS + 0.35 * w.s + 0.15 * (brk ? 1 : 0.4);
      const reasons: string[] = [];
      if (x.pctBelow >= 0.05) reasons.push(`${Math.round(x.pctBelow * 100)}% below typical from ${x.origin}`);
      else if (x.pctBelow <= -0.1) reasons.push(`Pricier than usual (+${Math.round(-x.pctBelow * 100)}%)`);
      if (w.note) reasons.push(w.note);
      if (brk) reasons.push(`Fits ${brk.name}`);
      picks.push(toPick(x, score, reasons));
    }
    picks.sort((a, b) => b.score - a.score);
    return { month, label: `${MONTH[m - 1]} ${month.slice(0, 4)}`, breakName: brk?.name ?? null, picks: picks.slice(0, 8) };
  });

  // Long weekends: holidays on Fri/Mon, plus Thanksgiving (Thu -> Sun).
  const now = new Date().toISOString().slice(0, 10);
  const longWeekends = holidays
    .filter((h) => h.date >= now)
    .map((h) => {
      const dt = new Date(h.date + 'T12:00:00Z');
      const dow = dt.getUTCDay();
      const add = (n: number) => new Date(dt.getTime() + n * 864e5).toISOString().slice(0, 10);
      if (dow === 1) return { name: h.name, start: add(-3), end: h.date };
      if (dow === 5) return { name: h.name, start: h.date, end: add(3) };
      if (dow === 4) return { name: h.name, start: h.date, end: add(3) };
      return null;
    })
    .filter((x): x is { name: string; start: string; end: string } => !!x)
    .slice(0, 8)
    .map((lw) => {
      const month = lw.start.slice(0, 7);
      const picks = dests
        .filter((d) => d.region !== 'Europe' && d.region !== 'Asia') // too far for 3-4 days
        .map((d) => cheapest.get(`${d.code}|${month}`))
        .filter((x): x is Deal => !!x)
        .sort((a, b) => a.price - b.price)
        .slice(0, 4)
        .map((x) => toPick(x, 0, [`From $${x.price} out of ${x.origin} in ${MONTH[Number(month.slice(5)) - 1]}`]));
      return { ...lw, picks };
    });

  const out: RecommendationsFile = { updatedAt: deals.updatedAt, months, longWeekends };
  writeJson('data/recommendations.json', out);
  console.log(`Recommendations for ${months.length} months, ${longWeekends.length} long weekends.`);
}

main();
