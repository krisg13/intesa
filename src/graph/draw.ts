// Everything drawn on the canvas: ties, people, labels, the traced path, and the world map behind the Geography view.
import { located, type Place } from '@/data/places';
import { MAPH, MAPW, landPath, placeXY } from '@/graph/geo';
import { YOU, adj, links, nodes, radius } from '@/model';
import { view } from '@/state';
import type { Person } from '@/types';

// ───────────────────────── rendering state ─────────────────────────
export const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
let rafId=0, animUntil=0;
/** Keep repainting for at least this many milliseconds. */
export function animate(ms: number){ animUntil=Math.max(animUntil,performance.now()+ms); if(!rafId) rafId=requestAnimationFrame(frame); }
function frame(){ rafId=0; draw(); if(!rafId && performance.now()<animUntil) rafId=requestAnimationFrame(frame); }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const HOP = reduced?0:380;
const ease = (t: number) => t<=0?0:t>=1?1:1-Math.pow(1-t,3);
const FONT = "et-book, Georgia, 'Times New Roman', serif";
function readTokens(){ const cs=getComputedStyle(document.documentElement); const g=(k: string)=>cs.getPropertyValue(k).trim();
  view.tokens={bg:g('--bg'),fg:g('--fg'),muted:g('--muted'),accent:g('--accent'),deg2:g('--deg2'),deg3:g('--deg3'),path:g('--path'),warm:g('--warm'),you:g('--you'),geo:g('--geo'),light:cs.colorScheme!=='dark'};
  themeBtn.textContent = view.tokens.light ? 'Dark' : 'Light'; }
export const themeBtn = document.getElementById('theme') as HTMLElement;
export function resize(){ view.DPR=Math.min(2,devicePixelRatio||1); view.W=canvas.clientWidth; view.H=canvas.clientHeight; canvas.width=view.W*view.DPR; canvas.height=view.H*view.DPR; draw(); }
const color = (n: Person) => n.degree===0?view.tokens.you:n.degree===1?view.tokens.accent:n.degree===2?view.tokens.deg2:view.tokens.deg3;
// ───────────────────────── drawing ─────────────────────────
function ctrl(a: Person, b: Person){ const sgn = a.id<b.id?1:-1; const dx=b.x-a.x, dy=b.y-a.y; return [(a.x+b.x)/2 - dy*.18*sgn, (a.y+b.y)/2 + dx*.18*sgn]; }
function edgePt(a: Person, b: Person, t: number){ if (view.mode!=='map') return [a.x+(b.x-a.x)*t, a.y+(b.y-a.y)*t]; const [cx,cy]=ctrl(a,b); const u=1-t; return [u*u*a.x+2*u*t*cx+t*t*b.x, u*u*a.y+2*u*t*cy+t*t*b.y]; }
function strokeEdge(a: Person, b: Person, t=1){ ctx.beginPath(); ctx.moveTo(a.x,a.y);
  if (view.mode!=='map'){ const [x,y]=edgePt(a,b,t); ctx.lineTo(x,y); }
  else if (t>=1){ const [cx,cy]=ctrl(a,b); ctx.quadraticCurveTo(cx,cy,b.x,b.y); }
  else { for (let i=1;i<=12;i++){ const [x,y]=edgePt(a,b,t*i/12); ctx.lineTo(x,y); } }
  ctx.stroke(); }
export function draw(){
  if (!view.W) return;
  const now = performance.now();
  ctx.setTransform(view.DPR,0,0,view.DPR,0,0); ctx.clearRect(0,0,view.W,view.H);
  const focus = view.selected || view.sugActive || view.matchSet;
  ctx.translate(view.transform.x, view.transform.y); ctx.scale(view.transform.k,view.transform.k);
  const k = view.transform.k; let more = false;
  for (const n of nodes){ n.life = reduced?1:ease((now-n.born)/900); if (n.life<1) more=true; const tg=(n===view.hover||n===view.selected)?1.28:1; n.hs += (tg-n.hs)*.22; if (Math.abs(tg-n.hs)>.004) more=true; }
  const P = view.pathSeq.length ? (HOP ? (now-view.pathT0)/HOP : 99) : 0; const reached = Math.floor(P);
  const onPath = (n: Person) => view.pathIdx.has(n) && view.pathIdx.get(n)!<=reached;

  // Geography is its own picture: the world and one spot per city. No ties, no individual people.
  if (view.mode==='map'){
    drawMap(k);
    if (view.sugActive){ const {a,b}=view.sugActive; ctx.save(); ctx.lineCap='round'; ctx.setLineDash([6/k,5/k]); ctx.lineDashOffset=-(now/40)%11/k; ctx.strokeStyle=view.tokens.warm; ctx.globalAlpha=.95; ctx.lineWidth=2/k; strokeEdge(a,b,1); ctx.restore(); more=true; }
    ctx.globalAlpha=1; if (more) animate(40); return;
  }

  ctx.lineCap='round';
  // with hundreds of people tied straight to you, their lines would ink the middle solid: let each one fade as they multiply
  const crowd = YOU.deg>120 ? Math.max(.1,120/YOU.deg) : 1;
  for (const l of links){
    if (view.pathLinks.has(l)) continue;
    const life = Math.min(l.source.life,l.target.life);
    let a = (focus ? .05 : .13 + .1*Math.min(1.2,l.w)) * life * ((l.source===YOU||l.target===YOU)?crowd:1); let col = view.tokens.fg; let w = (.45+l.w*.55)/k;
    if (view.selected && (l.source===view.selected||l.target===view.selected)) { a=.5*life; col=view.tokens.fg; w=1.1/k; }
    else if (view.matchSet && !view.selected && view.matchSet.has(l.source.id) && view.matchSet.has(l.target.id)) { a=.35*life; }
    ctx.strokeStyle=col; ctx.globalAlpha=a; ctx.lineWidth=w; strokeEdge(l.source,l.target,1);
  }
  if (view.pathSeq.length){
    ctx.strokeStyle=view.tokens.path; ctx.lineWidth=1.6/k; ctx.globalAlpha=.95; ctx.setLineDash([5/k,4/k]);
    view.pathSeq.forEach((h,i)=>{ const t=Math.max(0,Math.min(1,P-i)); if (t>0) strokeEdge(h.a,h.b,t); });
    ctx.setLineDash([]);
    if (P>=view.pathSeq.length && !reduced){
      const s=((now-view.pathT0-view.pathSeq.length*HOP)/(1400*view.pathSeq.length))%1; const idx=Math.min(view.pathSeq.length-1,Math.floor(s*view.pathSeq.length)); const tt=s*view.pathSeq.length-idx; const h=view.pathSeq[idx];
      const [x,y]=edgePt(h.a,h.b,tt); ctx.fillStyle=view.tokens.path; ctx.globalAlpha=1; ctx.beginPath(); ctx.arc(x,y,2.6/k,0,Math.PI*2); ctx.fill();
    }
    more = true;
  }
  if (view.sugActive){ const {a,b}=view.sugActive; ctx.save(); ctx.setLineDash([6/k,5/k]); ctx.lineDashOffset=-(now/40)%11/k; ctx.strokeStyle=view.tokens.warm; ctx.globalAlpha=.95; ctx.lineWidth=2/k;
    strokeEdge(a,b,1); ctx.restore(); more=true; }

  for (const n of nodes){
    const r = radius(n)*n.hs*(.3+.7*n.life); const c = color(n); const op = onPath(n);
    const sugLit = view.sugActive&&(n===view.sugActive.a||n===view.sugActive.b);
    let a = n.life;
    if (focus){ a *= (op||(view.selected&&adj.get(view.selected.id)!.has(n.id)&&reached>=view.pathSeq.length)||(view.matchSet&&!view.selected&&view.matchSet.has(n.id))||sugLit||n===view.hover) ? 1 : .14; }
    ctx.globalAlpha=a;
    const lit = op||n===view.hover||sugLit;
    ctx.shadowBlur=0; ctx.fillStyle=c; ctx.strokeStyle=c; ctx.globalAlpha=a;
    if (n.degree===3){ ctx.lineWidth=1/k; ctx.setLineDash([1.6/k,1.6/k]); ctx.beginPath(); ctx.arc(n.x,n.y,r+.6/k,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); }
    else { ctx.beginPath(); ctx.arc(n.x,n.y,r,0,Math.PI*2); ctx.fill(); }
    if (n.degree===0){ ctx.strokeStyle=view.tokens.fg; ctx.lineWidth=1/k; ctx.beginPath(); ctx.arc(n.x,n.y,r+5/k,0,Math.PI*2); ctx.stroke(); }
    if (lit && n.degree>0){ ctx.strokeStyle=sugLit?view.tokens.warm:view.tokens.fg; ctx.lineWidth=1.2/k; ctx.beginPath(); ctx.arc(n.x,n.y,r+4.5/k,0,Math.PI*2); ctx.stroke(); }
  }
  ctx.shadowBlur=0;

  ctx.textBaseline='middle'; ctx.textAlign='left';
  const placed: number[][]=[];
  for (const n of nodes){
    const lit = onPath(n)||n===view.hover||(view.sugActive&&(n===view.sugActive.a||n===view.sugActive.b));
    const show = lit || n.degree===0 || (n.degree===1 && k>.8 && !focus) || (n.degree===2 && k>1.6 && !focus) || (view.matchSet&&view.matchSet.has(n.id)&&k>.5) || (view.selected&&adj.get(view.selected.id)!.has(n.id)&&k>.6&&reached>=view.pathSeq.length);
    if (!show || n.life<.6) continue;
    const size = (n.degree===0?13.5:lit?14:12.5)/k; ctx.font = n.degree===0 ? `small-caps 400 ${size}px ${FONT}` : `italic 400 ${size}px ${FONT}`;
    const x=n.x+radius(n)*n.hs+7/k, y=n.y; const label = n.name; const wdt = ctx.measureText(label).width;
    const sub = (n===view.hover && n.degree>0) ? `${n.title} · ${n.company}` : '';
    const rect=[x-3/k,y-size*.7,wdt+6/k,size*(sub?2.5:1.4)];
    if (!lit && n.degree!==0 && placed.some(p=>rect[0]<p[0]+p[2]&&rect[0]+rect[2]>p[0]&&rect[1]<p[1]+p[3]&&rect[1]+rect[3]>p[1])) continue;
    placed.push(rect);
    ctx.globalAlpha = .75*n.life; ctx.fillStyle=view.tokens.bg; ctx.fillRect(rect[0],rect[1],Math.max(rect[2], sub?ctx.measureText(sub).width*.85+6/k:0),rect[3]);
    ctx.globalAlpha = (lit?1:.9)*n.life; ctx.fillStyle = lit? view.tokens.fg : view.tokens.muted; if (n.degree===0) ctx.fillStyle=view.tokens.fg;
    ctx.fillText(label,x,y);
    if (sub){ ctx.font=`400 ${10.5/k}px ${FONT}`; ctx.fillStyle=view.tokens.muted; ctx.fillText(sub,x,y+size*1.05); }
  }
  ctx.globalAlpha=1;
  if (more) animate(40);
}
/** Where to look so that every city with one of your people in it is in view: a centre and a zoom. The whole world if there is nobody yet. */
export function mapFit(): { x: number; y: number; k: number } {
  const pts = nodes.filter(n=>n!==YOU).map(n=>located(n.city)).filter((p): p is Place=>!!p).map(placeXY);
  const world = { x:0, y:0, k:Math.min(1,(view.W-40)/MAPW,(view.H-200)/MAPH) };
  if (!pts.length) return world;
  const x0=Math.min(...pts.map(p=>p.x)), x1=Math.max(...pts.map(p=>p.x)), y0=Math.min(...pts.map(p=>p.y)), y1=Math.max(...pts.map(p=>p.y));
  // room around the outermost spots for their halos and names
  const k=Math.min(2.2,(view.W-96)/Math.max(1,x1-x0),(view.H-320)/Math.max(1,y1-y0));
  return { x:(x0+x1)/2, y:(y0+y1)/2, k:Math.max(world.k,k) };
}
/** A city on the Geography view: where it is, how big its spot is drawn, and how many of your people are there. */
export interface Spot { key: string; name: string; x: number; y: number; r: number; count: number }
let spots: Spot[] = [];
/** The city spot under a point in map coordinates, if any. Small spots get a finger-sized target. */
export function spotAt(x: number, y: number, k: number): Spot | null {
  let best: Spot | null = null, bestD = Infinity;
  for (const s of spots){ const d=Math.hypot(x-s.x,y-s.y); if (d<=Math.max(s.r,16/k) && d<bestD){ best=s; bestD=d; } }
  return best;
}
function drawMap(k: number){
  ctx.save();
  ctx.beginPath(); ctx.rect(-MAPW/2,-MAPH/2,MAPW,MAPH); ctx.clip();
  const ink = (a: number) => view.tokens.light?`rgba(17,17,17,${a})`:`rgba(221,221,221,${a})`;
  if (landPath){ ctx.fillStyle = ink(.05); ctx.fill(landPath,'evenodd');
    ctx.strokeStyle = ink(.2); ctx.lineWidth=.7/k; ctx.lineJoin='round'; ctx.stroke(landPath); }

  // How many of your people are in each city, and how many of those the current search has lit.
  // People are grouped by the place their city means, so "Austin" and "Austin, TX" are one spot.
  const count = new Map<string, { p: Place; c: number }>(), lit = new Map<string, number>();
  for (const n of nodes){ if (n===YOU) continue; const p=located(n.city); if (!p) continue;
    const e=count.get(p.key); if (e) e.c++; else count.set(p.key,{ p, c:1 });
    if (view.matchSet && view.matchSet.has(n.id)) lit.set(p.key,(lit.get(p.key)||0)+1); }
  // Spots keep a readable size on screen at any zoom: small from far out, so neighbouring cities stay apart, larger as you move in.
  const grow = (.55+.65*Math.min(2,k))/k;
  spots = [...count.values()].map(({p,c})=>{ const g=placeXY(p); return { key:p.key, name:p.name, x:g.x, y:g.y, r:(5+2.4*Math.sqrt(c))*grow, count:c }; }).sort((a,b)=>b.count-a.count);
  const chosen = view.selected && view.selected!==YOU ? (located(view.selected.city)?.key ?? null) : null;
  const dim = (s: Spot) => view.matchSet ? (lit.has(s.key)?1:.14) : chosen ? (s.key===chosen?1:.3) : 1;

  ctx.fillStyle = view.tokens.geo;
  for (const s of spots){ const a=dim(s);
    ctx.globalAlpha=.16*a; ctx.beginPath(); ctx.arc(s.x,s.y,s.r*1.85,0,Math.PI*2); ctx.fill();   // a soft halo, so a concentration reads from far out
    ctx.globalAlpha=.88*a; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fill(); }
  // Your own city wears the ring you wear on the other view; the city of whoever is open gets a heavier one.
  ctx.strokeStyle = view.tokens.fg; ctx.globalAlpha=1;
  const homeKey = located(YOU.city)?.key; const home = spots.find(s=>s.key===homeKey); if (home && !chosen && dim(home)===1){ ctx.lineWidth=1/k; ctx.beginPath(); ctx.arc(home.x,home.y,home.r+3.5/k,0,Math.PI*2); ctx.stroke(); }
  const open = chosen && spots.find(s=>s.key===chosen); if (open){ ctx.lineWidth=1.4/k; ctx.beginPath(); ctx.arc(open.x,open.y,open.r+4/k,0,Math.PI*2); ctx.stroke(); }

  ctx.restore();   // names may run past the edge of the map

  // Names, biggest concentrations first; a name that would sit on another is left out until you move in.
  ctx.save(); ctx.textAlign='center'; ctx.textBaseline='top';
  const placed: number[][]=[];
  for (const s of spots){ const a=dim(s); if (a<.5 && !(view.matchSet||chosen)) continue;
    const size=12/k; ctx.font=`small-caps 400 ${size}px ${FONT}`; const w=ctx.measureText(s.name).width; const top=s.y+s.r+5/k;
    const rect=[s.x-w/2-4/k, top, w+8/k, size*2.4];
    if (a<1 || placed.some(p=>rect[0]<p[0]+p[2]&&rect[0]+rect[2]>p[0]&&rect[1]<p[1]+p[3]&&rect[1]+rect[3]>p[1])) continue;
    placed.push(rect);
    ctx.globalAlpha=.95; ctx.fillStyle=view.tokens.fg; ctx.fillText(s.name, s.x, top);
    const m=lit.get(s.key)||0; const tally = view.matchSet ? `${m} of ${s.count}` : s.count===1 ? '1 person' : `${s.count} people`;
    ctx.font=`italic 400 ${10.5/k}px ${FONT}`; ctx.fillStyle=view.tokens.muted; ctx.fillText(tally, s.x, top+size*1.15);
  }
  ctx.restore();
}
/** Read the theme's colours for the canvas, and follow theme and window changes. */
export function initTheme(){
readTokens();
new MutationObserver(()=>{readTokens();draw();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{readTokens();draw();});
addEventListener('resize',resize);
}
