// @ts-nocheck
import { LAND } from '@/data/land';
import { CITIES } from '@/data/cities';
import { R } from '@/lib/random';
import { YOU, nodes } from '@/model';

const LNG0=-180, LNG1=180, LAT0=84, LAT1=-60;
export const MAPW=2200, MAPH=Math.round(MAPW*(LAT0-LAT1)/(LNG1-LNG0));
export const lngX = lng => ((lng-LNG0)/(LNG1-LNG0)-0.5)*MAPW, latY = lat => ((LAT0-lat)/(LAT0-LAT1)-0.5)*MAPH;
export let landPath=null;
function buildLand(){ landPath=new Path2D(); for (const r of LAND){ landPath.moveTo(lngX(r[0]),latY(r[1])); for (let i=2;i<r.length;i+=2) landPath.lineTo(lngX(r[i]),latY(r[i+1])); landPath.closePath(); } }
export const geoXY = n => { const [lat,lng]=CITIES[n.city]||CITIES[YOU.city]||[39.5,-98.35]; return { x:lngX(lng), y:latY(lat) }; };
export function placeGeo(n){ const g=geoXY(n); n.gx=g.x+(R()-.5)*34; n.gy=g.y+(R()-.5)*34; }
export function init_geo_1(){
buildLand();
nodes.forEach(placeGeo);
}
