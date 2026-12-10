/**
 * Weekly: photo + summary (Wikipedia), top sights (Wikipedia geosearch ranked by page views),
 * monthly climate (Open-Meteo historical archive) and US holidays (Nager.Date).
 * All free and keyless.
 */
import { destinations, getJson, writeJson, readJson, sleep } from './lib.ts';
import type { Attraction, ClimateMonth, DestInfo, Destination, Holiday } from '../src/lib/types.ts';

const SKIP = /\b(station|street|avenue|road|boulevard|neighbou?rhood|district|school|college|university|hospital|airport|metro|subway|line|building|tower block|apartment|bank|company|corporation|consulate|embassy|ward|parish|borough|municipality|census|county|village|town|city|constituency|electoral|railway|bus|highway|expressway|interchange|bridge over|office|headquarters|hotel)\b/i;

const BAD_IMAGE = /(flag|coat[_ ]of[_ ]arms|escudo|seal|logo|map|locator|location|\.svg)/i;

/** Bigger version of a Special:FilePath thumbnail. */
const bigger = (thumb: string) => thumb.replace(/\?width=\d+/, '?width=1280');

interface WikiSummary {
  extract?: string;
  originalimage?: { source: string; width?: number };
  thumbnail?: { source: string };
  content_urls?: { desktop?: { page?: string } };
}

async function summary(title: string) {
  const s = await getJson<WikiSummary>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
  // Wikimedia only serves standard thumbnail steps (960/1280/1920). Use 1280px unless the original is smaller.
  const big = (s.originalimage?.width ?? 0) > 1280;
  let img = (big ? s.thumbnail?.source?.replace(/\/\d+px-/, '/1280px-') : s.originalimage?.source) ?? s.thumbnail?.source ?? null;
  // Lead images are sometimes a flag, seal or map - those make terrible hero photos.
  if (img && BAD_IMAGE.test(decodeURIComponent(img))) img = null;
  return { summary: s.extract ?? null, image: img, imagePage: s.content_urls?.desktop?.page ?? null };
}

interface GeoPage {
  title: string;
  description?: string;
  thumbnail?: { source: string };
  pageviews?: Record<string, number | null>;
}

// Wikidata types that are actually worth visiting.
const SIGHT_TYPES = [
  'Q570116', // tourist attraction
  'Q194195', // amusement park
  'Q2416723', // theme park
  'Q33506', // museum
  'Q207694', // art museum
  'Q40080', // beach
  'Q46169', // national park
  'Q22698', // park
  'Q43501', // zoo
  'Q2281788', // public aquarium
  'Q23413', // castle
  'Q16560', // palace
  'Q2977', // cathedral
  'Q839954', // archaeological site
  'Q1055421', // cenote
  'Q34038', // waterfall
  'Q8072', // volcano
  'Q167346', // botanical garden
  'Q179049', // nature reserve
  'Q12518', // tower
  'Q4989906', // monument
  'Q1107656', // garden
  'Q15243209', // historic district
  'Q57821', // fortification
];

async function attractions(d: Destination): Promise<Attraction[]> {
  // Dense big cities time out with a wide radius; resort areas need a wide one.
  const dense = ['LON', 'PAR', 'ROM', 'NYC', 'TYO', 'BCN', 'HNL'].includes(d.code);
  const radius = ['OGG', 'LIR', 'SJD', 'PUJ', 'MBJ', 'CUN'].includes(d.code) ? 60 : dense ? 8 : 35;
  // Dense cities: the type lookup times out, so take the most famous nearby places and
  // filter out districts/boroughs/etc. by their description instead.
  const typeFilter = dense
    ? '?item wdt:P131 ?admin.' // must be physically located somewhere (drops events, empires, organizations)
    : `VALUES ?type { ${SIGHT_TYPES.map((q) => 'wd:' + q).join(' ')} }
  ?item wdt:P31/wdt:P279? ?type.`;
  const minLinks = dense ? 25 : 0;
  const sparql = `
SELECT ?item ?itemLabel ?itemDescription ?img ?links ?article WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?loc. bd:serviceParam wikibase:center "Point(${d.lon} ${d.lat})"^^geo:wktLiteral; wikibase:radius "${radius}". }
  ${typeFilter}
  ?item wdt:P18 ?img.
  ?item wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} ORDER BY DESC(?links) LIMIT 40`;
  type B = { value: string };
  const r = await getJson<{ results: { bindings: { item: B; itemLabel: B; itemDescription?: B; img: B; links: B; article: B }[] } }>(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
    2,
  );
  const seen = new Set<string>();
  const out: Attraction[] = [];
  for (const b of r.results.bindings) {
    if (seen.has(b.item.value)) continue;
    seen.add(b.item.value);
    const desc = b.itemDescription?.value ?? '';
    if (/^Q\d+$/.test(b.itemLabel.value) || SKIP_SIGHT.test(desc) || SKIP_SIGHT.test(b.itemLabel.value)) continue;
    if (dense && (/^\d{4} /.test(b.itemLabel.value) || SKIP.test(desc) || NOT_A_PLACE.test(desc) || b.itemLabel.value === d.city || b.itemLabel.value === d.wiki)) continue;
    out.push({
      title: b.itemLabel.value,
      description: desc ? desc[0].toUpperCase() + desc.slice(1) : '',
      url: b.article.value,
      thumb: b.img.value.replace(/^http:/, 'https:') + '?width=480',
      views: Number(b.links.value),
    });
    if (out.length >= 8) break;
  }
  return out;
}

// Things Wikidata places at a coordinate that aren't somewhere you can visit.
const NOT_A_PLACE = /\b(language|organi[sz]ation|intergovernmental|attacks?|bombing|massacre|riots?|network|exchange|region|company|agency|event|war|election|television|radio|newspaper|team|club|band|film|series|former|demolished|destroyed|government|ministry|parliament|court|party|people|ethnic|dialect|award|festival|style|movement|type of|empire|kingdom|state|olympics|paralympics|cup|incident|protest|convention|treaty|area|commune|broadcaster|society|academy|scientific|learned|rapid transit|underground|metro|system|tournament|vendetta|revenge|century)\b/i;

const SKIP_SIGHT =/\b(cemetery|stadium|arena|church building in|parish|diocese|school|university|hospital|airport|station|office|headquarters|prison)\b/i;

async function wikiGeoAttractions(d: Destination): Promise<Attraction[]> {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'geosearch',
    ggscoord: `${d.lat}|${d.lon}`,
    ggsradius: '10000',
    ggslimit: '80',
    prop: 'pageimages|description|pageviews',
    piprop: 'thumbnail',
    pithumbsize: '480',
    pvipdays: '30',
  });
  const r = await getJson<{ query?: { pages: Record<string, GeoPage> } }>(`https://en.wikipedia.org/w/api.php?${p}`);
  const pages = Object.values(r.query?.pages ?? {});
  return pages
    .filter((pg) => pg.thumbnail && pg.description && !SKIP.test(pg.description) && pg.title !== d.wiki && !pg.title.includes(d.city + ' ('))
    .map((pg) => ({
      title: pg.title,
      description: pg.description!,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, '_'))}`,
      thumb: pg.thumbnail?.source ?? null,
      views: Object.values(pg.pageviews ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0),
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);
}

async function climate(d: Destination): Promise<ClimateMonth[]> {
  const p = new URLSearchParams({
    latitude: String(d.lat),
    longitude: String(d.lon),
    start_date: '2021-01-01',
    end_date: '2025-12-31',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    temperature_unit: 'fahrenheit',
    precipitation_unit: 'inch',
    timezone: 'auto',
  });
  const r = await getJson<{ daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] } }>(
    `https://archive-api.open-meteo.com/v1/archive?${p}`,
  );
  const acc = Array.from({ length: 12 }, () => ({ hi: 0, lo: 0, rain: 0, n: 0 }));
  r.daily.time.forEach((t, i) => {
    const hi = r.daily.temperature_2m_max[i];
    const lo = r.daily.temperature_2m_min[i];
    if (hi == null || lo == null) return;
    const m = Number(t.slice(5, 7)) - 1;
    acc[m].hi += hi;
    acc[m].lo += lo;
    acc[m].rain += (r.daily.precipitation_sum[i] ?? 0) > 0.04 ? 1 : 0;
    acc[m].n++;
  });
  return acc.map((a, i) => ({
    m: i + 1,
    hi: Math.round(a.hi / a.n),
    lo: Math.round(a.lo / a.n),
    rainDays: Math.round((a.rain / a.n) * 30),
  }));
}

async function holidays() {
  const y = new Date().getUTCFullYear();
  const out: Holiday[] = [];
  for (const year of [y, y + 1]) {
    const list = await getJson<{ date: string; name: string; global: boolean }[]>(`https://date.nager.at/api/v3/PublicHolidays/${year}/US`);
    for (const h of list) if (h.global) out.push({ date: h.date, name: h.name });
  }
  writeJson('data/holidays.json', out);
  console.log(`Saved ${out.length} holidays.`);
}

async function main() {
  const arg = process.argv[2];
  const missingOnly = arg === '--missing';
  const only = missingOnly ? undefined : arg?.toUpperCase();
  for (const d of destinations()) {
    if (only && d.code !== only) continue;
    const path = `data/destinations/${d.code}.json`;
    const prev = readJson<DestInfo | null>(path, null);
    if (missingOnly && prev) continue;
    const info: DestInfo = {
      code: d.code,
      image: prev?.image ?? null,
      imagePage: prev?.imagePage ?? null,
      summary: prev?.summary ?? null,
      climate: prev?.climate ?? [],
      attractions: prev?.attractions ?? [],
      updatedAt: new Date().toISOString(),
    };
    // Each source is independent: one failure keeps the previous value.
    try {
      Object.assign(info, await summary(d.wiki));
    } catch (e) {
      console.warn(`  ! summary ${d.code}: ${String((e as Error)?.message ?? e)}`);
    }
    try {
      let a = await attractions(d);
      if (a.length < 3) a = [...a, ...(await wikiGeoAttractions(d))].slice(0, 8);
      if (a.length) info.attractions = a;
    } catch (e) {
      console.warn(`  ! attractions ${d.code}: ${String((e as Error)?.message ?? e)}`);
    }
    try {
      info.climate = await climate(d);
    } catch (e) {
      console.warn(`  ! climate ${d.code}: ${String((e as Error)?.message ?? e)}`);
    }
    if (d.image) info.image = d.image; // manual override in config/destinations.json
    if (!info.image || BAD_IMAGE.test(decodeURIComponent(info.image))) {
      const sight = info.attractions.find((a) => a.thumb && !BAD_IMAGE.test(decodeURIComponent(a.thumb)));
      info.image = sight?.thumb ? bigger(sight.thumb) : null;
    }
    writeJson(path, info);
    console.log(`${d.code}: image=${!!info.image} sights=${info.attractions.length} climate=${info.climate.length}`);
    await sleep(1500);
  }
  try {
    await holidays();
  } catch (e) {
    console.warn(`  ! holidays: ${String((e as Error)?.message ?? e)}`);
  }
}

main();
