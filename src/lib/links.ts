// Deep links to booking sites, prefilled with dates. No API keys needed.

const enc = encodeURIComponent;

export function googleFlights(origin: string, dest: string, depart?: string, ret?: string | null) {
  let q = `Flights to ${dest} from ${origin}`;
  if (depart) q += ` on ${depart}`;
  if (depart && ret) q += ` through ${ret}`;
  return `https://www.google.com/travel/flights?q=${enc(q)}`;
}

export function kayakFlights(origin: string, dest: string, depart: string, ret: string | null, travelers = 1) {
  const r = ret ? `/${ret}` : '';
  return `https://www.kayak.com/flights/${origin}-${dest}/${depart}${r}/${travelers}adults?sort=price_a`;
}

export function bookingHotels(city: string, checkin?: string, checkout?: string | null, adults = 2, children = 2) {
  const p = new URLSearchParams({ ss: city, group_adults: String(adults), group_children: String(children), no_rooms: '1' });
  if (checkin) p.set('checkin', checkin);
  if (checkout) p.set('checkout', checkout);
  return `https://www.booking.com/searchresults.html?${p}`;
}

export function airbnb(city: string, checkin?: string, checkout?: string | null, adults = 4) {
  const p = new URLSearchParams({ adults: String(adults) });
  if (checkin) p.set('checkin', checkin);
  if (checkout) p.set('checkout', checkout);
  return `https://www.airbnb.com/s/${enc(city)}/homes?${p}`;
}

export function googleHotels(city: string) {
  return `https://www.google.com/travel/hotels/${enc(city)}`;
}

export function getYourGuide(city: string) {
  return `https://www.getyourguide.com/s/?q=${enc(city)}`;
}

export function viator(city: string) {
  return `https://www.viator.com/searchResults/all?text=${enc(city)}`;
}

export function tripadvisorThingsToDo(city: string) {
  return `https://www.tripadvisor.com/Search?q=${enc(city + ' things to do')}`;
}
