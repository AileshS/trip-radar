import destinationsJson from '../../config/destinations.json';
import familyJson from '../../config/family.json';
import trackedJson from '../../config/tracked.json';
import { mergeDestinations } from './trip';
import type { Destination, DealsFile, DestInfo, FamilyConfig, HistoryFile, InsightsFile, RecommendationsFile, Holiday, Deal, TrackedPlace, WindowsFile } from './types';

const dataFiles = import.meta.glob<{ default: unknown }>('../../data/*.json', { eager: true });
const infoFiles = import.meta.glob<{ default: DestInfo }>('../../data/destinations/*.json', { eager: true });
const historyFiles = import.meta.glob<{ default: HistoryFile }>('../../data/history/*.json', { eager: true });

function data<T>(name: string, fallback: T): T {
  return (dataFiles[`../../data/${name}.json`]?.default as T) ?? fallback;
}

export const tracked = trackedJson as TrackedPlace[];
export const curated = destinationsJson as Destination[];
export const destinations = mergeDestinations(curated, tracked);
export const family = familyJson as FamilyConfig;
export const destByCode = new Map(destinations.map((d) => [d.code, d]));

export const dealsFile = data<DealsFile>('deals', { updatedAt: '', source: 'mock', deals: [] });
export const deals = dealsFile.deals;
export const insights = data<InsightsFile>('insights', { updatedAt: '', destinations: {} }).destinations;
export const recommendations = data<RecommendationsFile>('recommendations', { updatedAt: '', months: [], longWeekends: [] });
export const holidays = data<Holiday[]>('holidays', []);
export const windows = data<WindowsFile>('windows', { updatedAt: '', windows: [] }).windows;
export const isSample = dealsFile.source === 'mock';

export function info(code: string): DestInfo | null {
  return infoFiles[`../../data/destinations/${code}.json`]?.default ?? null;
}

export function history(origin: string, dest: string): HistoryFile | null {
  return historyFiles[`../../data/history/${origin}-${dest}.json`]?.default ?? null;
}

/** Best deals: one per destination (its biggest % below typical), good tiers first. */
export function topDeals(n = 8): Deal[] {
  const seen = new Set<string>();
  const out: Deal[] = [];
  for (const d of deals) {
    if (seen.has(d.dest)) continue;
    seen.add(d.dest);
    out.push(d);
    if (out.length >= n) break;
  }
  return out;
}

export const goodDeals = deals.filter((d) => d.tier === 'deal' || d.tier === 'steal');
