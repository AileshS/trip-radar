/**
 * Pulls the cheapest round-trip fare for every origin x destination x month from the
 * Travelpayouts (Aviasales) Data API, then appends today's numbers to the price history.
 *
 *   TRAVELPAYOUTS_TOKEN=xxx npm run fetch:flights
 *
 * Without a token it leaves the existing data alone and exits cleanly, so the
 * scheduled workflow never wipes the site.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { destinations, family, readJson, writeJson, sleep, upcomingMonths, getJson, today, DATA } from './lib.ts';
import { appendHistory } from './history.ts';
import type { Fare, FaresFile } from '../src/lib/types.ts';

const TOKEN = process.env.TRAVELPAYOUTS_TOKEN?.trim();
const API = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';

interface TpTicket {
  origin: string;
  destination: string;
  price: number;
  airline: string;
  departure_at: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration?: number;
  duration_to?: number;
}

async function cheapest(origin: string, dest: string, month: string): Promise<Fare | null> {
  const p = new URLSearchParams({
    origin,
    destination: dest,
    departure_at: month,
    one_way: 'false',
    direct: 'false',
    sorting: 'price',
    currency: 'usd',
    limit: '5',
    token: TOKEN!,
  });
  const res = await getJson<{ success: boolean; data?: TpTicket[] }>(`${API}?${p}`);
  const t = (res.data ?? []).filter((x) => x && typeof x.price === 'number').sort((a, b) => a.price - b.price)[0];
  if (!t) return null;
  return {
    origin,
    dest,
    month,
    depart: t.departure_at.slice(0, 10),
    ret: t.return_at ? t.return_at.slice(0, 10) : null,
    price: Math.round(t.price),
    airline: t.airline ?? '',
    transfers: Math.max(t.transfers ?? 0, t.return_transfers ?? 0),
    durationMin: t.duration_to ?? t.duration ?? null,
  };
}

async function main() {
  if (!TOKEN) {
    console.warn('TRAVELPAYOUTS_TOKEN is not set - skipping flight fetch (existing data kept).');
    return;
  }
  const fam = family();
  const dests = destinations();
  const months = upcomingMonths(fam.monthsAhead);
  const fares: Fare[] = [];
  let calls = 0;
  let failures = 0;

  for (const o of fam.origins) {
    for (const d of dests) {
      for (const m of months) {
        try {
          const f = await cheapest(o.code, d.code, m);
          if (f) fares.push(f);
        } catch (e) {
          failures++;
          console.warn(`  ! ${o.code}-${d.code} ${m}: ${(e as Error).message}`);
        }
        calls++;
        await sleep(120); // stay well under the rate limit
      }
      process.stdout.write(`\r${o.code} -> ${d.code} done (${calls} calls, ${fares.length} fares)        `);
    }
  }
  console.log();

  // Don't overwrite good data with a broken run.
  if (fares.length < calls * 0.2) {
    const prev = readJson<FaresFile | null>('data/fares.json', null);
    console.error(`Only ${fares.length}/${calls} fares returned (${failures} errors). Keeping previous data from ${prev?.updatedAt ?? 'never'}.`);
    process.exitCode = 1;
    return;
  }

  // First real run: throw away the sample history so it never mixes with real prices.
  const prev = readJson<FaresFile | null>('data/fares.json', null);
  if (prev?.source === 'mock') {
    rmSync(join(DATA, 'history'), { recursive: true, force: true });
    console.log('Removed sample price history (first real fetch).');
  }

  const out: FaresFile = { updatedAt: new Date().toISOString(), source: 'travelpayouts', fares };
  writeJson('data/fares.json', out);
  appendHistory(fares, today());
  console.log(`Saved ${fares.length} fares, ${failures} errors.`);
}

main();
