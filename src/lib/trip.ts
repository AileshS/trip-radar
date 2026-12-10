// Pure helpers shared by the data scripts and the site.
import type { Destination, FamilyConfig, Fare, Holiday, TrackedPlace, TripWindow, WindowFare } from './types';

const DAY = 864e5;
const d = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z');
const iso = (t: Date | number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => iso(d(s).getTime() + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / DAY);

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** "US" -> 🇺🇸 */
export const flagEmoji = (cc: string) =>
  cc.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65));

/** A tracked place becomes a full destination (defaults fill what we don't know yet). */
export function trackedToDestination(t: TrackedPlace): Destination {
  return {
    code: t.code,
    city: t.city,
    country: t.country,
    flag: flagEmoji(t.countryCode || 'US'),
    region: 'Tracked',
    tags: [],
    lat: t.lat,
    lon: t.lon,
    typicalFare: 0, // learned from price history
    hotelPerNight: 180,
    wiki: t.city,
    blurb: '',
    tracked: true,
  };
}

/** Curated list + anything the family tracked that isn't already in it. */
export function mergeDestinations(curated: Destination[], tracked: TrackedPlace[]): Destination[] {
  const codes = new Set(curated.map((x) => x.code));
  const extra = tracked.filter((t) => !codes.has(t.code)).map(trackedToDestination);
  const trackedCodes = new Set(tracked.map((t) => t.code));
  return [...curated.map((c) => (trackedCodes.has(c.code) ? { ...c, tracked: true } : c)), ...extra];
}

/**
 * Every upcoming trip window: school breaks, US long weekends, and custom ranges from tracked places.
 * Long weekends: Monday/Friday holidays become Fri-Mon; Thanksgiving becomes Wed-Sun.
 */
export function buildWindows(family: FamilyConfig, holidays: Holiday[], tracked: TrackedPlace[], today = iso(Date.now())): TripWindow[] {
  const out: TripWindow[] = [];
  for (const b of family.schoolBreaks) {
    out.push({ id: `${slug(b.name)}-${b.start.slice(0, 4)}`, name: b.name, kind: 'break', start: b.start, end: b.end });
  }
  for (const h of holidays) {
    const dow = d(h.date).getUTCDay();
    let start: string | null = null, end: string | null = null;
    if (dow === 1) { start = addDays(h.date, -3); end = h.date; }
    else if (dow === 5) { start = h.date; end = addDays(h.date, 3); }
    else if (dow === 4 && /thanksgiving/i.test(h.name)) { start = addDays(h.date, -1); end = addDays(h.date, 3); }
    if (!start || !end) continue;
    // Skip long weekends already inside a school break.
    if (out.some((w) => w.kind === 'break' && start! >= w.start && end! <= w.end)) continue;
    const name = h.name.replace('Labour', 'Labor').replace(/^Washington's Birthday$/, "Presidents' Day");
    out.push({ id: `${slug(name)}-${h.date.slice(0, 4)}`, name, kind: 'weekend', start, end });
  }
  for (const t of tracked) {
    for (const w of t.windows) {
      const m = /^custom:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/.exec(w);
      if (!m) continue;
      const id = `custom-${m[1]}-${m[2]}`;
      if (!out.some((x) => x.id === id)) out.push({ id, name: 'Custom dates', kind: 'custom', start: m[1], end: m[2] });
    }
  }
  return out.filter((w) => w.end >= today && w.start > addDays(today, 1)).sort((a, b) => a.start.localeCompare(b.start));
}

/** Does a round trip fit the window? Short windows need near-exact dates; long breaks allow any 3-14 night trip inside. */
export function fitsWindow(w: TripWindow, depart: string, ret: string | null): boolean {
  if (!ret) return false;
  const len = daysBetween(w.start, w.end);
  if (len <= 6) {
    return depart >= addDays(w.start, -1) && depart <= addDays(w.start, 1) && ret >= addDays(w.end, -1) && ret <= addDays(w.end, 1);
  }
  const nights = daysBetween(depart, ret);
  return depart >= addDays(w.start, -1) && ret <= addDays(w.end, 1) && nights >= 3 && nights <= 14;
}

/**
 * For each window x destination: the cheapest ticket that fits the window (exact),
 * otherwise the cheapest fare that month (estimate) so every place still shows a ballpark.
 */
export function matchWindows(windows: TripWindow[], tickets: Fare[], monthly: Fare[], dests: string[]): Record<string, WindowFare[]> {
  const out: Record<string, WindowFare[]> = {};
  for (const w of windows) {
    const list: WindowFare[] = [];
    const month = w.start.slice(0, 7);
    for (const dest of dests) {
      const exact = tickets.filter((t) => t.dest === dest && fitsWindow(w, t.depart, t.ret)).sort((a, b) => a.price - b.price)[0];
      if (exact) {
        list.push({ dest, origin: exact.origin, price: exact.price, depart: exact.depart, ret: exact.ret!, airline: exact.airline, transfers: exact.transfers, match: 'exact' });
        continue;
      }
      const est = monthly.filter((f) => f.dest === dest && f.month === month).sort((a, b) => a.price - b.price)[0];
      if (est) {
        list.push({ dest, origin: est.origin, price: est.price, depart: w.start, ret: w.end, airline: est.airline, transfers: est.transfers, match: 'estimate' });
      }
    }
    out[w.id] = list.sort((a, b) => a.price - b.price);
  }
  return out;
}
