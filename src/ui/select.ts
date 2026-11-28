// @ts-nocheck
import { HOP, animate, draw } from '@/graph/draw';
import { flyTo } from '@/graph/interact';
import { YOU, bfs, linkBetween } from '@/model';
import { view } from '@/state';
import { hint, page, panel, scrimR, sheet, sugBody, syncEmpty } from '@/ui/dom';
import { setFocus } from '@/ui/edit';
import { renderPanel } from '@/ui/panel';

export function select(n){
  if (view.editing && view.editing!==n){ view.editing=null; view.draft=null; }
  if (document.body.classList.contains('focusing')) setFocus(false);
  view.selected = n; view.pathNodes=new Set(); view.pathLinks=new Set(); view.pathIdx=new Map(); view.pathSeq=[]; hint.classList.add('gone');
  if (!n){ panel.hidden=true; scrimR.classList.remove('on'); syncEmpty(); draw(); return; }
  view.sugActive=null; sugBody.querySelectorAll('.sug.on').forEach(e=>e.classList.remove('on'));
  const path = bfs(YOU,n) || [n]; path.forEach((p,i)=>{ view.pathNodes.add(p); view.pathIdx.set(p,i); });
  for (let i=1;i<path.length;i++){ const l=linkBetween(path[i-1],path[i]); view.pathLinks.add(l); view.pathSeq.push({a:path[i-1],b:path[i],l}); }
  view.pathT0 = performance.now();
  renderPanel(n,path); panel.hidden=false; scrimR.classList.add('on'); syncEmpty(); page.scrollTop=0; sheet('peek');
  const k = Math.max(view.transform.k, 1.3); flyTo(n.x, n.y, k);
  animate(HOP*view.pathSeq.length+200);
}
export function setSug(s,clearSelect=true){ view.sugActive=s; if (s&&clearSelect){ view.selected=null; view.pathNodes=new Set(); view.pathLinks=new Set(); view.pathIdx=new Map(); view.pathSeq=[]; panel.hidden=true; scrimR.classList.remove('on'); } animate(40); }
