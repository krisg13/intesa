// The Geography view: a plain projection of the world, and where each person sits on it.
import { LAND } from '@/data/land';
import { located, type Place } from '@/data/places';
import { R } from '@/lib/random';
import { YOU } from '@/model';
import type { Person } from '@/types';

const LNG0=-180, LNG1=180, LAT0=84, LAT1=-60;
export const MAPW=2200, MAPH=Math.round(MAPW*(LAT0-LAT1)/(LNG1-LNG0));
export const lngX = (lng: number) => ((lng-LNG0)/(LNG1-LNG0)-0.5)*MAPW, latY = (lat: number) => ((LAT0-lat)/(LAT0-LAT1)-0.5)*MAPH;
export let landPath: Path2D | null = null;
export function buildLand(){ landPath=new Path2D(); for (const r of LAND){ landPath.moveTo(lngX(r[0]),latY(r[1])); for (let i=2;i<r.length;i+=2) landPath.lineTo(lngX(r[i]),latY(r[i+1])); landPath.closePath(); } }
/** Where a city is on the map. Unknown cities fall back to yours, then to the middle of the United States. */
export const placeXY = (p: Place) => ({ x:lngX(p.lng), y:latY(p.lat) });
export const geoXY = (n: { city: string }) => { const p=located(n.city)||located(YOU.city); return p ? placeXY(p) : { x:lngX(-98.35), y:latY(39.5) }; };
export function placeGeo(n: Person){ const g=geoXY(n); n.gx=g.x+(R()-.5)*34; n.gy=g.y+(R()-.5)*34; }
