// @ts-nocheck
import * as d3 from '@/lib/d3';
import { animate, canvas, draw, reduced } from '@/graph/draw';
import { sim } from '@/graph/sim';
import { YOU } from '@/model';
import { view } from '@/state';
import { isPhone } from '@/ui/dom';
import { select, setSug } from '@/ui/select';

// ───────────────────────── interaction ─────────────────────────
function toSim(ev){ const [px,py]=d3.pointer(ev,canvas); return [(px-view.transform.x)/view.transform.k,(py-view.transform.y)/view.transform.k]; }
function findAt(ev){ const [x,y]=toSim(ev); return sim.find(x,y,16/view.transform.k); }
export const zoom = d3.zoom().scaleExtent([.25,5]).filter(ev=>{ if (ev.type==='mousedown'||ev.type==='touchstart'||ev.type==='pointerdown') return !findAt(ev); return !ev.ctrlKey && !ev.button; })
  .on('zoom',ev=>{ view.transform=ev.transform; draw(); });
let moved=false;
const drag = d3.drag().container(canvas).subject(ev=>findAt(ev.sourceEvent||ev))
  .on('start',ev=>{ moved=false; if(!ev.active) sim.alphaTarget(.3).restart(); ev.subject.fx=ev.subject.x; ev.subject.fy=ev.subject.y; canvas.classList.add('grabbing'); })
  .on('drag',ev=>{ moved=true; const [x,y]=toSim(ev.sourceEvent); ev.subject.fx=x; ev.subject.fy=y; })
  .on('end',ev=>{ if(!ev.active) sim.alphaTarget(0); canvas.classList.remove('grabbing'); if (ev.subject!==YOU||view.mode==='map'){ ev.subject.fx=null; ev.subject.fy=null; } if(!moved) select(ev.subject); });
let downPt=null;
function viewCenter(){ if (!isPhone()) return [view.W/2,view.H/2]; const st=document.body.dataset.sheet; const top=64, bottom = st==='peek' ? view.H*.5 : st==='full' ? view.H : view.H-100; return [view.W/2,(top+bottom)/2]; }
export function flyTo(x,y,k){ const [cx,cy]=viewCenter(); const t=d3.zoomIdentity.translate(cx-x*k,cy-y*k).scale(k); d3.select(canvas).transition().duration(reduced?0:750).ease(d3.easeCubicOut).call(zoom.transform,t); }
export const fitK=()=>Math.max(.35,Math.min(.9,view.W/1150,view.H/820));
export function init_interact_1(){
d3.select(canvas).call(drag).call(zoom).on('dblclick.zoom',null);
canvas.addEventListener('pointerdown',ev=>{ downPt=[ev.clientX,ev.clientY]; });
canvas.addEventListener('click',ev=>{ if (downPt && Math.hypot(ev.clientX-downPt[0],ev.clientY-downPt[1])<4 && !findAt(ev)) { if (view.selected||view.sugActive) { select(null); setSug(null);} } });
canvas.addEventListener('dblclick',ev=>{ if (!findAt(ev)) flyTo(0,0,fitK()); });
canvas.addEventListener('pointermove',ev=>{ const n=findAt(ev); if (n!==view.hover){ view.hover=n; canvas.classList.toggle('point',!!n); animate(400); } });
canvas.addEventListener('pointerleave',()=>{ view.hover=null; animate(400); });
}
