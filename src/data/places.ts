// Where cities are, and the lists the forms suggest from. A handful of cities are built in so the map can draw at once;
// the full lists (37,000 places, 2,300 US colleges; see scripts/build-data.mjs) arrive a moment after the page opens.
import { CITIES } from '@/data/cities';
import { findPlace, fold, parsePlaces, placeLabel, suggestPlaces, suggestSchools, type Gazetteer, type Place } from '@/lib/places';

export type { Place };
let g: Gazetteer | null = null, schools: string[] = [];
const regions = typeof Intl!=='undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'],{ type:'region' }) : null;
/** "GB" → "United Kingdom". */
export const region = (cc: string) => { try{ return regions?.of(cc) || cc; }catch(e){ return cc; } };

// What each typed city resolved to last time, so a returning map is placed before the list has loaded.
const KEPT='intesa.places.v1';
type Kept = Record<string, [number, number, string, string]>;
let kept: Kept = {}; try{ kept=JSON.parse(localStorage.getItem(KEPT)||'{}') as Kept; }catch(e){}
let saving=0;
const keep=(text: string, p: Place)=>{ const was=kept[text]; if (was && was[3]===p.key) return; kept[text]=[p.lat,p.lng,p.name,p.key];
  clearTimeout(saving); saving=window.setTimeout(()=>{ try{ localStorage.setItem(KEPT,JSON.stringify(kept)); }catch(e){} },800); };

const memo=new Map<string, Place | null>();
function builtIn(text: string): Place | null {
  const f=fold(text.split(',')[0]); const name=Object.keys(CITIES).find(k=>fold(k)===f); if (!name) return null;
  const [lat,lng]=CITIES[name]; return { name, admin:'', cc:'', lat, lng, key:f+'||' };
}
/** The place a person's city means, or null if it cannot be found (yet). Cheap to call on every frame. */
export function located(text: string | undefined): Place | null {
  const t=(text||'').trim(); if (!t) return null;
  const hit=memo.get(t); if (hit!==undefined) return hit;
  let p: Place | null=null;
  if (g){ p=findPlace(g,t,region); if (p) keep(t,p); }
  else { const k=kept[t]; p = k ? { name:k[2], admin:'', cc:'', lat:k[0], lng:k[1], key:k[3] } : builtIn(t); }
  memo.set(t,p); return p;
}
/** A city as it should be stored: the list's spelling, with a state or country only when the name alone means a bigger place. */
export function tidyCity(text: string | undefined): string {
  const t=(text||'').trim(); if (!g || !t) return t;
  const p=findPlace(g,t,region); return p ? placeLabel(g,p,region) : t;
}
export const cityOptions=(typed: string)=> g ? [...new Set(suggestPlaces(g,typed,8,region).map(p=>placeLabel(g!,p,region)))] : [];
export const schoolOptions=(typed: string)=> suggestSchools(schools,typed,8);
export const placesReady=()=>!!g;

/** Fetch the lists. Resolves true if the city list arrived. Quietly does nothing where the files cannot be reached. */
export async function loadPlaces(): Promise<boolean> {
  const text=async (file: string)=>{ try{ const r=await fetch(file); return r.ok ? await r.text() : ''; }catch(e){ return ''; } };
  const [c,s]=await Promise.all([text('data/cities.tsv'),text('data/schools.tsv')]);
  if (s) schools=s.split('\n').map(l=>l.split('\t')[0]).filter(Boolean);
  if (!c) return false;
  g=parsePlaces(c); memo.clear(); return true;
}
