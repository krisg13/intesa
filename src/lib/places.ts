// Turning what someone typed for a city into a place on the map, and suggesting places as they type.
// Pure: the list itself is loaded elsewhere (data/places.ts) and handed in.

export interface Place { name: string; admin: string; cc: string; lat: number; lng: number; key: string }
export interface Gazetteer { all: Place[]; byName: Map<string, Place[]> }
/** How a country code reads in words ("GB" → "United Kingdom"). Given by the caller so this file stays free of the browser. */
export type RegionName = (cc: string) => string;

/** Lower case, no accents, no punctuation: "São Paulo" and "sao paulo" are the same key. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const STATES: Record<string, string> = { alabama:'AL', alaska:'AK', arizona:'AZ', arkansas:'AR', california:'CA', colorado:'CO', connecticut:'CT', delaware:'DE',
  'district of columbia':'DC', florida:'FL', georgia:'GA', hawaii:'HI', idaho:'ID', illinois:'IL', indiana:'IN', iowa:'IA', kansas:'KS', kentucky:'KY', louisiana:'LA',
  maine:'ME', maryland:'MD', massachusetts:'MA', michigan:'MI', minnesota:'MN', mississippi:'MS', missouri:'MO', montana:'MT', nebraska:'NE', nevada:'NV',
  'new hampshire':'NH', 'new jersey':'NJ', 'new mexico':'NM', 'new york':'NY', 'north carolina':'NC', 'north dakota':'ND', ohio:'OH', oklahoma:'OK', oregon:'OR',
  pennsylvania:'PA', 'rhode island':'RI', 'south carolina':'SC', 'south dakota':'SD', tennessee:'TN', texas:'TX', utah:'UT', vermont:'VT', virginia:'VA',
  washington:'WA', 'west virginia':'WV', wisconsin:'WI', wyoming:'WY' };
/** Names people use that the list spells differently. */
const ALIAS: Record<string, string> = { nyc:'new york city', 'new york':'new york city', manhattan:'new york city', sf:'san francisco', 'san fran':'san francisco',
  la:'los angeles', philly:'philadelphia', vegas:'las vegas', dc:'washington', 'washington dc':'washington', 'washington d c':'washington', nola:'new orleans',
  'saint louis':'st louis', 'saint paul':'st paul', 'saint petersburg':'st petersburg', bombay:'mumbai', saigon:'ho chi minh city' };
const COUNTRY: Record<string, string> = { us:'US', usa:'US', 'u s':'US', 'u s a':'US', america:'US', 'united states':'US', 'united states of america':'US',
  uk:'GB', 'u k':'GB', england:'GB', scotland:'GB', wales:'GB', britain:'GB', 'great britain':'GB', uae:'AE', korea:'KR', 'south korea':'KR', russia:'RU' };

export function parsePlaces(text: string): Gazetteer {
  const all: Place[] = [], byName = new Map<string, Place[]>();
  for (const line of text.split('\n')) {
    const [name, admin, cc, lat, lng] = line.split('\t'); if (!name || !cc) continue;
    const f = fold(name), p: Place = { name, admin: admin || '', cc, lat: +lat, lng: +lng, key: `${f}|${admin || ''}|${cc}` };
    all.push(p); const list = byName.get(f); if (list) list.push(p); else byName.set(f, [p]);
  }
  return { all, byName };
}

/** Does this qualifier ("tx", "texas", "france", "fr") describe the place? */
function fits(p: Place, q: string, region: RegionName) {
  if (!q) return true;
  if (q === p.admin.toLowerCase() || q === p.cc.toLowerCase() || COUNTRY[q] === p.cc) return true;
  if (p.cc === 'US' && STATES[q] === p.admin) return true;
  return fold(region(p.cc)) === q;
}
function named(g: Gazetteer, name: string) { return g.byName.get(ALIAS[name] || name) || g.byName.get(name.replace(/^saint /, 'st ')) || g.byName.get(name.replace(/^st /, 'saint ')) || null; }

/**
 * The place meant by "Austin", "Austin, TX", "Austin Texas", "Paris, France". With nothing to tell two places of one
 * name apart, the bigger one wins. Null when the list has no such name.
 */
export function findPlace(g: Gazetteer, text: string, region: RegionName = cc => cc): Place | null {
  const parts = String(text || '').split(',').map(fold).filter(Boolean); if (!parts.length) return null;
  const [name, ...rest] = parts;
  let list = named(g, name), quals = rest;
  if (!list && !rest.length) {   // no comma: the last word or two may be the state, as in "Austin TX" or "Portland Maine"
    const w = name.split(' ');
    for (let cut = w.length - 1; cut >= 1 && !list; cut--) { list = named(g, w.slice(0, cut).join(' ')); if (list) quals = [w.slice(cut).join(' ')]; }
  }
  if (!list) return null;
  return list.find(p => quals.every(q => fits(p, q, region))) || list[0];
}

/** How to write a place so that reading it back finds the same place: bare when it is the biggest of its name. */
export function placeLabel(g: Gazetteer, p: Place, region: RegionName = cc => cc): string {
  const same = g.byName.get(fold(p.name)); if (!same || same[0] === p) return p.name;
  return `${p.name}, ${p.cc === 'US' && p.admin ? p.admin : region(p.cc)}`;
}

/** Places whose name starts with what has been typed, biggest first. A typed qualifier narrows them. */
export function suggestPlaces(g: Gazetteer, typed: string, limit = 8, region: RegionName = cc => cc): Place[] {
  const [head, ...rest] = String(typed || '').split(','); const t = fold(head); if (t.length < 2) return [];
  const q = fold(rest.join(' ')); const start = ALIAS[t] || t; const out: Place[] = [];
  for (const p of g.all) {   // the list is in order of size, so the first matches are the likeliest
    const f = fold(p.name); if (!f.startsWith(start) && !f.startsWith(t)) continue;
    if (q && !fits(p, q, region) && !(p.cc === 'US' && Object.keys(STATES).some(s => s.startsWith(q) && STATES[s] === p.admin)) && !fold(region(p.cc)).startsWith(q) && !p.admin.toLowerCase().startsWith(q)) continue;
    out.push(p); if (out.length >= limit) break;
  }
  return out;
}

/** Schools whose name contains every word typed, in list order. */
export function suggestSchools(names: string[], typed: string, limit = 8): string[] {
  const words = fold(typed).split(' ').filter(Boolean); if (!words.length || words.join('').length < 2) return [];
  const out: string[] = [];
  for (const n of names) { const f = ' ' + fold(n); if (words.every(w => f.includes(' ' + w))) { out.push(n); if (out.length >= limit) break; } }
  return out;
}
