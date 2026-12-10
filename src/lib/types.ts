export interface Destination {
  code: string;
  city: string;
  country: string;
  flag: string;
  region: string;
  tags: string[];
  lat: number;
  lon: number;
  typicalFare: number;
  hotelPerNight: number;
  wiki: string;
  blurb: string;
  /** Optional hand-picked hero photo URL (overrides Wikipedia). */
  image?: string;
  /** True for places added from the Track page (not in the curated list). */
  tracked?: boolean;
}

/** A place the family asked to track, saved by the Track page into config/tracked.json. */
export interface TrackedPlace {
  code: string; // IATA city/airport code
  city: string;
  country: string;
  countryCode: string; // ISO-2
  lat: number;
  lon: number;
  /** Window ids ("spring-break-2027", "long-weekends") or "custom:YYYY-MM-DD:YYYY-MM-DD". */
  windows: string[];
  addedAt: string;
}

/** A trip time frame: a school break, a long weekend, or a custom range someone tracked. */
export interface TripWindow {
  id: string;
  name: string;
  kind: 'break' | 'weekend' | 'custom';
  start: string; // YYYY-MM-DD (first day away)
  end: string; // YYYY-MM-DD (day back)
}

/** Best flight found for one destination in one window. */
export interface WindowFare {
  dest: string;
  origin: string;
  price: number;
  depart: string;
  ret: string;
  airline: string;
  transfers: number;
  /** "exact" = a cached fare on these dates; "estimate" = cheapest that month, dates may differ. */
  match: 'exact' | 'estimate';
}

export interface WindowsFile {
  updatedAt: string;
  windows: (TripWindow & { fares: WindowFare[] })[];
}

export interface Origin {
  code: string;
  name: string;
  note?: string;
  lat: number;
  lon: number;
}

export interface FamilyConfig {
  siteName: string;
  tagline: string;
  origins: Origin[];
  travelers: number;
  monthsAhead: number;
  dealThreshold: number;
  stealThreshold: number;
  schoolBreaks: { name: string; start: string; end: string }[];
}

/** Cheapest round-trip fare found for one origin -> destination in one month. */
export interface Fare {
  origin: string;
  dest: string;
  month: string; // YYYY-MM
  depart: string; // YYYY-MM-DD
  ret: string | null;
  price: number; // USD, round trip, per person
  airline: string;
  transfers: number;
  durationMin: number | null;
}

export interface FaresFile {
  updatedAt: string;
  source: 'travelpayouts' | 'mock';
  fares: Fare[];
}

export interface HistoryPoint {
  d: string; // YYYY-MM-DD observed
  min: number; // cheapest across all months
  months: Record<string, number>;
}

export interface HistoryFile {
  route: string;
  points: HistoryPoint[];
}

export type Tier = 'steal' | 'deal' | 'normal' | 'high';
export type Advice = 'book' | 'watch' | 'typical';

export interface Deal extends Fare {
  baseline: number;
  pctBelow: number; // 0.25 => 25% below typical; negative => above
  tier: Tier;
  trend7d: number | null; // relative change of this route-month vs ~7 days ago
  advice: Advice;
}

export interface DealsFile {
  updatedAt: string;
  source: 'travelpayouts' | 'mock';
  deals: Deal[];
}

export interface DestInsight {
  dest: string;
  best: Deal | null;
  bestByOrigin: Record<string, Deal>;
  byMonth: { month: string; price: number; origin: string; tier: Tier }[];
  cheapestMonth: string | null;
  priciestMonth: string | null;
  bestWeekday: string | null;
}

export interface InsightsFile {
  updatedAt: string;
  destinations: Record<string, DestInsight>;
}

export interface ClimateMonth {
  m: number; // 1-12
  hi: number; // °F
  lo: number;
  rainDays: number;
}

export interface Attraction {
  title: string;
  description: string;
  url: string;
  thumb: string | null;
  views: number;
}

export interface DestInfo {
  code: string;
  image: string | null;
  imagePage: string | null;
  summary: string | null;
  climate: ClimateMonth[];
  attractions: Attraction[];
  updatedAt: string;
}

export interface Holiday {
  date: string;
  name: string;
}

export interface Pick {
  dest: string;
  score: number;
  price: number;
  origin: string;
  depart: string;
  ret: string | null;
  tier: Tier;
  reasons: string[];
}

export interface RecommendationsFile {
  updatedAt: string;
  months: { month: string; label: string; breakName: string | null; picks: Pick[] }[];
  longWeekends: { name: string; start: string; end: string; picks: Pick[] }[];
}
