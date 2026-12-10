import { readJson, writeJson } from './lib.ts';
import type { Fare, HistoryFile } from '../src/lib/types.ts';

const MAX_DAYS = 400;

/** Merges one observation day into data/history/{ORIGIN}-{DEST}.json (keeps the lowest price per day). */
export function appendHistory(fares: Fare[], day: string) {
  const byRoute = new Map<string, Fare[]>();
  for (const f of fares) {
    const k = `${f.origin}-${f.dest}`;
    (byRoute.get(k) ?? byRoute.set(k, []).get(k)!).push(f);
  }
  for (const [route, list] of byRoute) {
    const path = `data/history/${route}.json`;
    const hist = readJson<HistoryFile>(path, { route, points: [] });
    const months: Record<string, number> = {};
    for (const f of list) months[f.month] = Math.min(months[f.month] ?? Infinity, f.price);
    const min = Math.min(...Object.values(months));

    const existing = hist.points.find((p) => p.d === day);
    if (existing) {
      for (const [m, v] of Object.entries(months)) existing.months[m] = Math.min(existing.months[m] ?? Infinity, v);
      existing.min = Math.min(existing.min, min);
    } else {
      hist.points.push({ d: day, min, months });
    }
    hist.points.sort((a, b) => a.d.localeCompare(b.d));
    hist.points = hist.points.slice(-MAX_DAYS);
    writeJson(path, hist, false);
  }
}
