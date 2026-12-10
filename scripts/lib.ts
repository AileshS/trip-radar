import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Destination, FamilyConfig, TrackedPlace } from '../src/lib/types.ts';
import { mergeDestinations } from '../src/lib/trip.ts';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = join(ROOT, 'data');
export const USER_AGENT = 'TripRadar/1.0 (family travel planner; github actions)';

export function readJson<T>(path: string, fallback?: T): T {
  const full = path.startsWith(ROOT) ? path : join(ROOT, path);
  if (!existsSync(full)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing file: ${full}`);
  }
  return JSON.parse(readFileSync(full, 'utf8').replace(/^﻿/, '')) as T; // tolerate Windows BOM
}

export function writeJson(path: string, value: unknown, pretty = true) {
  const full = path.startsWith(ROOT) ? path : join(ROOT, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(value, null, pretty ? 2 : 0) + '\n');
}

export const tracked = () => readJson<TrackedPlace[]>('config/tracked.json', []);
/** Curated destinations + places the family tracked from the site. */
export const destinations = () => mergeDestinations(readJson<Destination[]>('config/destinations.json'), tracked());
export const family = () => readJson<FamilyConfig>('config/family.json');

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const today = () => new Date().toISOString().slice(0, 10);

/** The next `n` months as YYYY-MM, starting with the current month. */
export function upcomingMonths(n: number, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export async function getJson<T>(url: string, tries = 4): Promise<T> {
  let lastErr: unknown = new Error(`Failed: ${url}`);
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
      if (res.status === 429) {
        lastErr = new Error(`429 rate limited (${new URL(url).host})`);
        await sleep(5000 * (i + 1));
        continue;
      }
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.replace(/token=[^&]+/, 'token=***')}`);
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
      await sleep(800 * (i + 1));
    }
  }
  throw lastErr;
}
