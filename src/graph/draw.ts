// Everything drawn on the canvas: ties, people, labels, the traced path, and the world map behind the Geography view.
import { CITIES } from '@/data/cities';
import { MAPH, MAPW, geoXY, landPath, latY, lngX } from '@/graph/geo';
import { adj, links, nodes, radius } from '@/model';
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
  view.tokens={bg:g('--bg'),fg:g('--fg'),muted:g('--muted'),accent:g('--accent'),deg2:g('--deg2'),deg3:g('--deg3'),path:g('--path'),warm:g('--warm'),you:g('--you'),light:cs.colorScheme!=='dark'};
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

  if (view.mode==='map') drawMap(k);

  ctx.lineCap='round';
  for (const l of links){
    if (view.pathLinks.has(l)) continue;
    const life = Math.min(l.source.life,l.target.life);
    let a = (focus ? .05 : (view.mode==='map'?.07:.13) + .1*Math.min(1.2,l.w)) * life; let col = view.tokens.fg; let w = (.45+l.w*.55)/k*(view.mode==='map'?.7:1);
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
    const geo = view.mode==='map'; const r = radius(n)*n.hs*(.3+.7*n.life)*(geo?.55:1); const c = color(n); const op = onPath(n);
    const sugLit = view.sugActive&&(n===view.sugActive.a||n===view.sugActive.b);
    let a = n.life*(geo && !(op||n===view.hover||sugLit) ? (n.degree<=1?.8:.5) : 1);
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
function drawMap(k: number){
  ctx.save();
  ctx.beginPath(); ctx.rect(-MAPW/2,-MAPH/2,MAPW,MAPH); ctx.clip();
  const ink = (a: number) => view.tokens.light?`rgba(17,17,17,${a})`:`rgba(221,221,221,${a})`;
  if (landPath){ ctx.fillStyle = ink(.04); ctx.fill(landPath,'evenodd');
    ctx.strokeStyle = ink(.22); ctx.lineWidth=.7/k; ctx.lineJoin='round'; ctx.stroke(landPath); }
  ctx.strokeStyle = ink(.06); ctx.lineWidth=1/k;
  for (let lng=-150; lng<=150; lng+=30){ const x=lngX(lng); ctx.beginPath(); ctx.moveTo(x,-MAPH/2); ctx.lineTo(x,MAPH/2); ctx.stroke(); }
  for (let lat=-60; lat<=60; lat+=30){ const y=latY(lat); ctx.beginPath(); ctx.moveTo(-MAPW/2,y); ctx.lineTo(MAPW/2,y); ctx.stroke(); }
  ctx.textAlign='center'; ctx.textBaseline='top';
  const counts: Record<string, number> = {}; nodes.forEach(n=>counts[n.city]=(counts[n.city]||0)+1);
  for (const [name] of Object.entries(CITIES)){
    const g = geoXY({city:name}); const c = counts[name]||0; const rr = 18 + Math.sqrt(c)*9;
    ctx.strokeStyle = ink(.3); ctx.setLineDash([2/k,3/k]); ctx.beginPath(); ctx.arc(g.x,g.y,rr,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle=view.tokens.muted; ctx.globalAlpha=.95; ctx.font=`small-caps 400 ${12/k}px ${FONT}`; ctx.fillText(name, g.x, g.y+rr+6/k);
    if (k>.6){ ctx.font=`italic 400 ${10.5/k}px ${FONT}`; ctx.fillText(c+' people', g.x, g.y+rr+20/k); }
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
