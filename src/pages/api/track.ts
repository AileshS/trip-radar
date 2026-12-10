/**
 * POST /api/track  - add, update or remove a tracked place in config/tracked.json on GitHub.
 * The commit triggers the GitHub Action, which fetches prices for it within a few minutes.
 *
 * Vercel environment variables:
 *   FAMILY_CODE   passcode family members type once on the Track page
 *   GITHUB_TOKEN  fine-grained token with "Contents: Read and write" on the repo only
 *   GITHUB_REPO   e.g. AileshS/trip-radar
 */
import type { APIRoute } from 'astro';
import type { TrackedPlace } from '../../lib/types';

export const prerender = false;

const PATH = 'config/tracked.json';
const MAX_PLACES = 40;
const WINDOW_ID = /^[a-z0-9-]{3,60}$/;
const CUSTOM = /^custom:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/;

interface Body {
  action?: 'add' | 'remove' | 'verify';
  familyCode?: string;
  place?: Partial<TrackedPlace>;
}

export const POST: APIRoute = async ({ request }) => {
  const env = (k: string) => (import.meta.env[k] as string | undefined) ?? process.env[k];
  const FAMILY_CODE = env('FAMILY_CODE');
  const TOKEN = env('GITHUB_TOKEN');
  const REPO = env('GITHUB_REPO');
  if (!FAMILY_CODE || !TOKEN || !REPO) return json({ error: 'Tracking is not set up yet (missing Vercel settings).' }, 503);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: 'Bad request.' }, 400);
  }
  if (!safeEqual(String(body.familyCode ?? '').trim().toLowerCase(), FAMILY_CODE.trim().toLowerCase())) {
    return json({ error: 'That family code is not right.' }, 401);
  }
  if (body.action === 'verify') return json({ ok: true });

  const code = String(body.place?.code ?? '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return json({ error: 'Pick a place from the search results.' }, 400);

  // Validate before touching GitHub.
  let place: TrackedPlace | null = null;
  if (body.action !== 'remove') {
    const cleaned = clean(body.place ?? {}, code);
    if (typeof cleaned === 'string') return json({ error: cleaned }, 400);
    place = cleaned;
  }

  try {
    return await save(github(TOKEN, REPO), code, place);
  } catch (e) {
    console.error('track failed', e);
    return json({ error: 'Could not reach GitHub. Check the GITHUB_TOKEN and GITHUB_REPO settings in Vercel.' }, 502);
  }
};

/** place = null means remove. */
async function save(gh: ReturnType<typeof github>, code: string, place: TrackedPlace | null): Promise<Response> {
  // Retry once if someone else (or the data bot) committed in between.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { list, sha } = await gh.read();
    let message: string;
    if (!place) {
      const next = list.filter((p) => p.code !== code);
      if (next.length === list.length) return json({ ok: true, tracked: list });
      list.length = 0;
      list.push(...next);
      message = `track: stop tracking ${code}`;
    } else {
      const i = list.findIndex((p) => p.code === code);
      if (i >= 0) list[i] = { ...place, addedAt: list[i].addedAt };
      else if (list.length >= MAX_PLACES) return json({ error: `Already tracking ${MAX_PLACES} places. Remove one first.` }, 400);
      else list.push(place);
      message = `track: ${place.city} (${code}) for ${place.windows.join(', ')}`;
    }
    const res = await gh.write(list, sha, message);
    if (res.ok) return json({ ok: true, tracked: list });
    if (res.status !== 409 && res.status !== 422) return json({ error: `GitHub said ${res.status}. Check the GITHUB_TOKEN setting.` }, 502);
  }
  return json({ error: 'Someone else just saved. Try again.' }, 409);
}

/** Validates and normalizes a place from the browser. Returns an error string if invalid. */
function clean(p: Partial<TrackedPlace>, code: string): TrackedPlace | string {
  const city = String(p.city ?? '').trim().slice(0, 60);
  const country = String(p.country ?? '').trim().slice(0, 60);
  const countryCode = String(p.countryCode ?? '').toUpperCase();
  const lat = Number(p.lat), lon = Number(p.lon);
  if (!city || !/^[A-Z]{2}$/.test(countryCode) || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return 'Pick a place from the search results.';
  }
  const today = new Date().toISOString().slice(0, 10);
  const maxDate = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);
  const windows = [...new Set((Array.isArray(p.windows) ? p.windows : []).map(String))].slice(0, 12);
  for (const w of windows) {
    const m = CUSTOM.exec(w);
    if (m) {
      if (!(m[1] >= today && m[2] > m[1] && m[2] <= maxDate)) return 'Custom dates must be in the future, with the return after the departure.';
    } else if (!WINDOW_ID.test(w)) {
      return 'Unknown time frame.';
    }
  }
  if (!windows.length) return 'Choose at least one time frame.';
  return { code, city, country, countryCode, lat, lon, windows, addedAt: new Date().toISOString() };
}

function github(token: string, repo: string) {
  const url = `https://api.github.com/repos/${repo}/contents/${PATH}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'trip-radar', 'X-GitHub-Api-Version': '2022-11-28' };
  return {
    async read(): Promise<{ list: TrackedPlace[]; sha?: string }> {
      const res = await fetch(url, { headers });
      if (res.status === 404) return { list: [] };
      if (!res.ok) throw new Error(`GitHub read failed: ${res.status}`);
      const j = (await res.json()) as { content: string; sha: string };
      const text = Buffer.from(j.content, 'base64').toString('utf8').replace(/^﻿/, '');
      return { list: JSON.parse(text || '[]') as TrackedPlace[], sha: j.sha };
    },
    write(list: TrackedPlace[], sha: string | undefined, message: string) {
      const content = Buffer.from(JSON.stringify(list, null, 2) + '\n').toString('base64');
      return fetch(url, { method: 'PUT', headers, body: JSON.stringify({ message, content, sha }) });
    },
  };
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
