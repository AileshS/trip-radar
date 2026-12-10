import { destinations, family, readJson, tracked, writeJson } from './lib.ts';
import { buildWindows, matchWindows } from '../src/lib/trip.ts';
import type { Fare, Holiday, WindowsFile } from '../src/lib/types.ts';

/** Matches fares to every upcoming break / long weekend / custom range and writes data/windows.json. */
export function writeWindows(tickets: Fare[], monthly: Fare[]) {
  const windows = buildWindows(family(), readJson<Holiday[]>('data/holidays.json', []), tracked());
  const matched = matchWindows(windows, tickets, monthly, destinations().map((d) => d.code));
  const out: WindowsFile = {
    updatedAt: new Date().toISOString(),
    windows: windows.map((w) => ({ ...w, fares: matched[w.id] ?? [] })),
  };
  writeJson('data/windows.json', out, false);
  const exact = out.windows.reduce((n, w) => n + w.fares.filter((f) => f.match === 'exact').length, 0);
  console.log(`Windows: ${out.windows.length} (${exact} exact-date fares found).`);
}
