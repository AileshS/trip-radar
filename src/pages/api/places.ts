// GET /api/places?q=nashville -> cities with airports (Travelpayouts autocomplete, keyless).
import type { APIRoute } from 'astro';

export const prerender = false;

interface TpPlace {
  type: string;
  code: string;
  name: string;
  country_name: string;
  country_code: string;
  coordinates?: { lat: number; lon: number };
}

export const GET: APIRoute = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
  if (q.length < 2) return json([]);
  const api = new URL('https://autocomplete.travelpayouts.com/places2');
  api.searchParams.set('term', q);
  api.searchParams.set('locale', 'en');
  api.searchParams.append('types[]', 'city');
  try {
    const res = await fetch(api, { headers: { 'User-Agent': 'TripRadar/1.0' } });
    if (!res.ok) return json({ error: 'Search is unavailable right now.' }, 502);
    const list = (await res.json()) as TpPlace[];
    const places = list
      .filter((p) => p.type === 'city' && /^[A-Z]{3}$/.test(p.code) && p.coordinates)
      .slice(0, 8)
      .map((p) => ({
        code: p.code,
        city: p.name,
        country: p.country_name,
        countryCode: p.country_code,
        lat: Math.round(p.coordinates!.lat * 1000) / 1000,
        lon: Math.round(p.coordinates!.lon * 1000) / 1000,
      }));
    return json(places, 200, 'public, max-age=86400');
  } catch {
    return json({ error: 'Search is unavailable right now.' }, 502);
  }
};

function json(body: unknown, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });
}
