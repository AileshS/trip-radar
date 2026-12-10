/**
 * Pulls round-trip fares for every origin x destination x month from the Travelpayouts
 * (Aviasales) Data API. Keeps the cheapest per month (data/fares.json + price history) and
 * uses ALL returned tickets to find fares on the exact dates of each break / long weekend
 * (data/windows.json).
 *
 *   TRAVELPAYOUTS_TOKEN=xxx npm run fetch:flights
 *
 * Without a token it leaves the existing data alone and exits cleanly.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { destinations, family, readJson, writeJson, sleep, upcomingMonths, getJson, today, DATA } from './lib.ts';
import { appendHistory } from './history.ts';
import { writeWindows } from './windows-out.ts';
import type { Fare, FaresFile } from '../src/lib/types.ts';

const TOKEN = process.env.TRAVELPAYOUTS_TOKEN?.trim();
const API = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';

interface TpTicket {
  price: number;
  airline: string;
  departure_at: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration_to?: number;
  duration?: number;
}

async function tickets(origin: string, dest: string, month: string): Promise<Fare[]> {
  const p = new URLSearchParams({
    origin,
    destination: dest,
    departure_at: month,
    one_way: 'false',
    direct: 'false',
    sorting: 'price',
    unique: 'false',
    currency: 'usd',
    limit: '200',
    token: TOKEN!,
  });
  const res = await getJson<{ data?: TpTicket[] }>(`${API}?${p}`);
  return (res.data ?? [])
    .filter((t) => t && typeof t.price === 'number' && t.departure_at)
    .map((t) => ({
      origin,
      dest,
      month,
      depart: t.departure_at.slice(0, 10),
      ret: t.return_at ? t.return_at.slice(0, 10) : null,
      price: Math.round(t.price),
      airline: t.airline ?? '',
      transfers: Math.max(t.transfers ?? 0, t.return_transfers ?? 0),
      durationMin: t.duration_to ?? t.duration ?? null,
    }));
}

async function main() {
  if (!TOKEN) {
    console.warn('TRAVELPAYOUTS_TOKEN is not set - skipping flight fetch (existing data kept).');
    return;
  }
  const fam = family();
  const dests = destinations();
  const months = upcomingMonths(fam.monthsAhead);
  const all: Fare[] = [];
  const cheapest: Fare[] = [];
  let calls = 0, failures = 0, withData = 0;

  for (const o of fam.origins) {
    for (const d of dests) {
      if (d.code === o.code) continue;
      for (const m of months) {
        try {
          const list = await tickets(o.code, d.code, m);
          if (list.length) {
            withData++;
            all.push(...list);
            cheapest.push(list.reduce((a, b) => (b.price < a.price ? b : a)));
          }
        } catch (e) {
          failures++;
          console.warn(`  ! ${o.code}-${d.code} ${m}: ${String((e as Error)?.message ?? e)}`);
        }
        calls++;
        await sleep(120);
      }
    }
    console.log(`${o.code}: done (${calls} calls, ${withData} with fares, ${all.length} tickets)`);
  }

  // Don't overwrite good data with a broken run.
  if (failures > calls * 0.5 || cheapest.length === 0) {
    console.error(`${failures}/${calls} calls failed. Keeping previous data.`);
    process.exitCode = 1;
    return;
  }

  // First real run: throw away the sample history so it never mixes with real prices.
  const prev = readJson<FaresFile | null>('data/fares.json', null);
  if (prev?.source === 'mock') {
    rmSync(join(DATA, 'history'), { recursive: true, force: true });
    console.log('Removed sample price history (first real fetch).');
  }

  writeJson('data/fares.json', { updatedAt: new Date().toISOString(), source: 'travelpayouts', fares: cheapest } satisfies FaresFile);
  appendHistory(cheapest, today());
  writeWindows(all, cheapest);
  console.log(`Saved ${cheapest.length} monthly fares from ${all.length} tickets, ${failures} errors.`);
}

main();
