const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export const monthShort = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1];
export const monthLong = (ym: string) => `${MONTHS_LONG[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const monthName = (m: number) => MONTHS_LONG[m - 1];

const asDate = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z');
export const dayShort = (iso: string) => {
  const d = asDate(iso);
  return `${DOW[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
export const dateTiny = (iso: string) => {
  const d = asDate(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
export const nights = (a: string, b: string | null) => (b ? Math.round((asDate(b).getTime() - asDate(a).getTime()) / 864e5) : null);

export const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

export function ago(iso: string) {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export const AIRLINES: Record<string, string> = {
  AA: 'American', UA: 'United', WN: 'Southwest', DL: 'Delta', AS: 'Alaska', NK: 'Spirit', F9: 'Frontier', B6: 'JetBlue',
  AM: 'Aeroméxico', Y4: 'Volaris', VB: 'Viva', BA: 'British Airways', AF: 'Air France', KL: 'KLM', LH: 'Lufthansa',
  IB: 'Iberia', AZ: 'ITA', NH: 'ANA', JL: 'JAL', HA: 'Hawaiian', CM: 'Copa', AV: 'Avianca', TK: 'Turkish', VS: 'Virgin Atlantic',
  SY: 'Sun Country', G4: 'Allegiant', MX: 'Breeze', WS: 'WestJet', AC: 'Air Canada', EK: 'Emirates', QR: 'Qatar',
};
export const airline = (code: string) => AIRLINES[code] ?? code ?? '';

export const TAG_LABELS: Record<string, string> = {
  beach: 'Beach', mountains: 'Mountains', city: 'City', 'theme-parks': 'Theme parks', adventure: 'Adventure', international: 'International', family: 'Family',
};

export const tierLabel = { steal: 'Steal', deal: 'Deal', normal: 'Typical', high: 'Pricey' } as const;
export const adviceLabel = { book: 'Book now', watch: 'Wait & watch', typical: 'Fair price' } as const;

/** 🇲🇽 -> "mx" */
export const flagIso = (emoji: string) =>
  [...emoji].map((c) => c.codePointAt(0)! - 0x1f1e6).filter((n) => n >= 0 && n < 26).map((n) => String.fromCharCode(97 + n)).join('');

export const stops =(n: number) => (n === 0 ? 'Nonstop' : n === 1 ? '1 stop' : `${n} stops`);
