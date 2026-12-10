/**
 * Generates realistic SAMPLE fares + 60 days of history so the site works before an API token exists.
 * The site shows a "sample data" banner while data/fares.json has source = "mock".
 * A real fetch overwrites all of this.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { destinations, family, writeJson, readJson, tracked, upcomingMonths, DATA } from './lib.ts';
import { appendHistory } from './history.ts';
import { writeWindows } from './windows-out.ts';
import { buildWindows } from '../src/lib/trip.ts';
import type { Fare, FaresFile, Holiday } from '../src/lib/types.ts';

let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// Seasonal multipliers (Jan..Dec) by region
const SEASON: Record<string, number[]> = {
  'Caribbean & Mexico': [1.05, 1.1, 1.3, 1.05, 0.9, 1.0, 1.15, 0.95, 0.75, 0.8, 0.9, 1.25],
  'Central America': [1.1, 1.1, 1.25, 1.0, 0.85, 0.9, 1.05, 0.9, 0.75, 0.8, 0.95, 1.2],
  Hawaii: [1.05, 1.0, 1.1, 0.95, 0.85, 1.1, 1.2, 1.0, 0.8, 0.85, 0.95, 1.25],
  USA: [0.85, 0.9, 1.15, 0.95, 1.0, 1.15, 1.2, 0.95, 0.85, 0.95, 1.05, 1.2],
  Europe: [0.85, 0.85, 0.95, 1.05, 1.15, 1.3, 1.35, 1.2, 1.0, 0.9, 0.85, 1.1],
  Asia: [0.95, 0.9, 1.15, 1.25, 1.05, 1.0, 1.15, 1.1, 0.95, 1.05, 1.0, 1.1],
};
const ORIGIN_FACTOR: Record<string, number> = { AUS: 1.04, HOU: 0.96, DFW: 0.98 };
const AIRLINES = ['AA', 'UA', 'WN', 'DL', 'AS', 'NK', 'F9', 'B6'];

function main() {
  const fam = family();
  const months = upcomingMonths(fam.monthsAhead);
  rmSync(join(DATA, 'history'), { recursive: true, force: true });

  // A handful of routes get a deliberate price drop so deals show up.
  const hot = new Set<string>();
  for (let i = 0; i < 26; i++) {
    const d = destinations()[Math.floor(rand() * destinations().length)];
    const o = fam.origins[Math.floor(rand() * fam.origins.length)];
    hot.add(`${o.code}-${d.code}-${months[Math.floor(rand() * months.length)]}`);
  }

  const DAYS = 60;
  let latest: Fare[] = [];
  for (let day = DAYS; day >= 0; day--) {
    const obs = new Date(Date.now() - day * 864e5).toISOString().slice(0, 10);
    const fares: Fare[] = [];
    for (const o of fam.origins) {
      for (const d of destinations()) {
        for (const m of months) {
          const mi = Number(m.slice(5)) - 1;
          let price = (d.typicalFare || 450) * (SEASON[d.region]?.[mi] ?? 1) * (ORIGIN_FACTOR[o.code] ?? 1);
          price *= 0.9 + rand() * 0.2; // daily noise
          price *= 1 + Math.sin((day + d.code.charCodeAt(0)) / 9) * 0.06; // slow drift
          if (hot.has(`${o.code}-${d.code}-${m}`) && day < 4) price *= 0.58 + rand() * 0.12;
          // Never a departure in the past (current month starts 3 days out).
          const minDay = m === months[0] ? Math.min(27, new Date().getUTCDate() + 3) : 1;
          const dayOfMonth = minDay + Math.floor(rand() * (28 - minDay));
          const depart = `${m}-${String(dayOfMonth).padStart(2, '0')}`;
          const len = d.region === 'Europe' || d.region === 'Asia' ? 9 : 5;
          const ret = new Date(new Date(depart + 'T12:00:00Z').getTime() + (len + Math.floor(rand() * 3)) * 864e5).toISOString().slice(0, 10);
          fares.push({
            origin: o.code,
            dest: d.code,
            month: m,
            depart,
            ret,
            price: Math.round(price),
            airline: AIRLINES[Math.floor(rand() * AIRLINES.length)],
            transfers: d.region === 'Asia' || d.region === 'Europe' ? 1 : rand() < 0.5 ? 0 : 1,
            durationMin: null,
          });
        }
      }
    }
    appendHistory(fares, obs);
    latest = fares;
  }

  const out: FaresFile = { updatedAt: new Date().toISOString(), source: 'mock', fares: latest };
  writeJson('data/fares.json', out);

  // Some routes also get a fare on the exact dates of a break / long weekend (like real cached data).
  const windows = buildWindows(fam, readJson<Holiday[]>('data/holidays.json', []), tracked());
  const tickets: Fare[] = [...latest];
  for (const w of windows) {
    for (const f of latest.filter((x) => x.month === w.start.slice(0, 7))) {
      if (rand() < 0.4) tickets.push({ ...f, depart: w.start, ret: w.end, price: Math.round(f.price * (0.95 + rand() * 0.35)) });
    }
  }
  writeWindows(tickets, latest);
  console.log(`Mock: ${latest.length} fares, ${DAYS + 1} days of history.`);
}

main();
