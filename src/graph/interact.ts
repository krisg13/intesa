// Fingers and mice on the map: pan, zoom, tap to open someone. A mouse can also drag a person to rearrange the web;
// a finger cannot, because on a phone every pinch and swipe lands on somebody and would shove the web about instead.
import * as d3 from '@/lib/d3';
import type { D3DragEvent } from 'd3-drag';
import type { D3ZoomEvent, ZoomTransform } from 'd3-zoom';
import { animate, canvas, draw, mapFit, reduced, spotAt } from '@/graph/draw';
import { sim } from '@/graph/sim';
import { YOU, nodes } from '@/model';
import { view } from '@/state';
import type { Person } from '@/types';
import { isPhone, q } from '@/ui/dom';
import { select, setSug } from '@/ui/select';

type AnyPointer = MouseEvent | PointerEvent | TouchEvent | D3DragEvent<HTMLCanvasElement, unknown, Person | undefined>;
/** Where on the canvas an event happened. A finger reports its place on the touch, not on the event, which d3.pointer does not read. */
function at(ev: AnyPointer): [number, number] {
  let e: unknown=ev; while (e && typeof e==='object' && 'sourceEvent' in e && e.sourceEvent) e=e.sourceEvent;
  const te=e as TouchEvent, t=(te.changedTouches&&te.changedTouches[0])||(te.touches&&te.touches[0]);
  if (t){ const r=canvas.getBoundingClientRect(); return [t.clientX-r.left-canvas.clientLeft, t.clientY-r.top-canvas.clientTop]; }
  return d3.pointer(ev,canvas);
}
function toSim(ev: AnyPointer){ const [px,py]=at(ev); return [(px-view.transform.x)/view.transform.k,(py-view.transform.y)/view.transform.k]; }
/** The person under the pointer. Geography shows cities, not people, so there it is nobody. */
function findAt(ev: AnyPointer){ if (view.mode==='map') return undefined; const [x,y]=toSim(ev); return sim.find(x,y,16/view.transform.k); }
function cityAt(ev: AnyPointer){ if (view.mode!=='map') return null; const [x,y]=toSim(ev); return spotAt(x,y,view.transform.k); }
/** Put a word in the search line, as if it had been typed. Deferred so the tap that asked for it does not close the list. */
/** `place` narrows it to the people in that one city, rather than everyone with the word somewhere on their page. */
function lookUp(term: string, place=''){ setTimeout(()=>{ q.value=term; q.dataset.place=place?place+'\n'+term:''; q.dispatchEvent(new Event('input',{bubbles:true})); },0); }
/** The part of the screen the map shows through: below the search line, above the bar or the sheet. */
function visible(){ if (!isPhone()) return [0,0,view.W,view.H]; const st=document.body.dataset.sheet; return [0,64,view.W, st==='peek' ? view.H*.5 : st==='full' ? view.H : view.H-100]; }
/**
 * Where a pan or pinch may leave the map. Zoomed out so it all fits, it stays wholly on screen; zoomed in, it can be
 * moved until its edge reaches the middle of the screen and no further. Either way it cannot be lost off the side.
 */
function keepInView(t: ZoomTransform): ZoomTransform {
  let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
  for (const n of nodes){ if (!isFinite(n.x) || !isFinite(n.y)) continue; if (n.x<x0) x0=n.x; if (n.x>x1) x1=n.x; if (n.y<y0) y0=n.y; if (n.y>y1) y1=n.y; }
  if (!isFinite(x0)) return t;
  const [vx0,vy0,vx1,vy1]=visible(), PAD=30;
  const shift=(a: number, b: number, v0: number, v1: number)=>{   // the map's edges and the screen's, along one axis
    if (b-a<=v1-v0) return a<v0 ? v0-a : b>v1 ? v1-b : 0;
    const mid=(v0+v1)/2; return a>mid ? mid-a : b<mid ? mid-b : 0; };
  const dx=shift(x0*t.k+t.x-PAD, x1*t.k+t.x+PAD, vx0, vx1), dy=shift(y0*t.k+t.y-PAD, y1*t.k+t.y+PAD, vy0, vy1);
  return dx||dy ? d3.zoomIdentity.translate(t.x+dx,t.y+dy).scale(t.k) : t;
}
const isTouch=(ev: Event)=>ev.type.startsWith('touch');
export const zoom = d3.zoom<HTMLCanvasElement, unknown>().scaleExtent([.05,5]).constrain(keepInView).filter((ev: MouseEvent)=>{ if (isTouch(ev)) return true; if (ev.type==='mousedown'||ev.type==='pointerdown') return !findAt(ev); return !ev.ctrlKey && !ev.button; })
  .on('zoom',(ev: D3ZoomEvent<HTMLCanvasElement, unknown>)=>{ view.transform=ev.transform; draw(); });
let moved=false;
type Drag = D3DragEvent<HTMLCanvasElement, unknown, Person>;
const drag = d3.drag<HTMLCanvasElement, unknown, Person | undefined>().container(canvas).touchable(false).subject(ev=>findAt(ev.sourceEvent||ev))
  .on('start',(ev: Drag)=>{ moved=false; if(!ev.active) sim.alphaTarget(.3).restart(); ev.subject.fx=ev.subject.x; ev.subject.fy=ev.subject.y; canvas.classList.add('grabbing'); })
  .on('drag',(ev: Drag)=>{ moved=true; const [x,y]=toSim(ev.sourceEvent); ev.subject.fx=x; ev.subject.fy=y; })
  .on('end',(ev: Drag)=>{ if(!ev.active) sim.alphaTarget(0); canvas.classList.remove('grabbing'); if (ev.subject!==YOU||view.mode==='map'){ ev.subject.fx=null; ev.subject.fy=null; } if(!moved) select(ev.subject); });
let downPt: [number, number] | null=null;
/** The middle of the part of the map not covered by the sheet. */
function viewCenter(){ if (!isPhone()) return [view.W/2,view.H/2]; const st=document.body.dataset.sheet; const top=64, bottom = st==='peek' ? view.H*.5 : st==='full' ? view.H : view.H-100; return [view.W/2,(top+bottom)/2]; }
export function flyTo(x: number, y: number, k: number){ const [cx,cy]=viewCenter(); const t=d3.zoomIdentity.translate(cx-x*k,cy-y*k).scale(k); d3.select(canvas).transition().duration(reduced?0:750).ease(d3.easeCubicOut).call(zoom.transform,t); }
/** The zoom at which the whole web is in view. A small map keeps its usual size; a large one (a thousand people brought in at once) steps back until it fits. */
export function fitK(){
  const usual=Math.max(.35,Math.min(.9,view.W/1150,view.H/820)); let reach=0;
  for (const n of nodes){ const r=Math.hypot(n.x||0,n.y||0); if (isFinite(r) && r>reach) reach=r; }
  const [,vy0,,vy1]=visible(); return Math.max(.05,Math.min(usual,(view.W-24)/(2*reach+40),(vy1-vy0)/(2*reach+40)));
}
export function initPointer(){
  d3.select(canvas).call(drag).call(zoom).on('dblclick.zoom',null);
  canvas.addEventListener('pointerdown',ev=>{ downPt=[ev.clientX,ev.clientY]; });
  canvas.addEventListener('click',ev=>{ if (!downPt || Math.hypot(ev.clientX-downPt[0],ev.clientY-downPt[1])>=4) return;
    const city=cityAt(ev); if (city){ lookUp(city.name,city.key); return; }   // tapping a city lists who is there
    if (view.mode==='map' && q.value) lookUp('');                    // tapping away from the cities puts the whole map back
    // A tap on someone opens them. Usually the drag gesture has already done it; this catches the taps it does not see.
    const n=findAt(ev); if (n){ if (n!==view.selected) select(n); return; }
    if (view.selected||view.sugActive) { select(null); setSug(null);} });
  canvas.addEventListener('dblclick',ev=>{ if (view.mode==='map'){ const f=mapFit(); flyTo(f.x,f.y,f.k); } else if (!findAt(ev)) flyTo(0,0,fitK()); });
  canvas.addEventListener('pointermove',ev=>{ if (view.mode==='map'){ view.hover=null; canvas.classList.toggle('point',!!cityAt(ev)); return; }
    const n=findAt(ev) ?? null; if (n!==view.hover){ view.hover=n; canvas.classList.toggle('point',!!n); animate(400); } });
  canvas.addEventListener('pointerleave',()=>{ view.hover=null; animate(400); });
}
