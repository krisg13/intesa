// The search line: find people by any word, light them on the map, or start adding someone.
import { CFG } from '@/config';
import { cloud } from '@/data/cloud';
import { draw } from '@/graph/draw';
import { RING, matchNode, nodes } from '@/model';
import { view } from '@/state';
import type { Person } from '@/types';
import { cloudSheet } from '@/ui/account';
import { importContacts } from '@/ui/contacts';
import { esc, hint, isPhone, panelBody, q, results } from '@/ui/dom';
import { addPerson, cancelEdit, startNew } from '@/ui/edit';
import { select, setSug } from '@/ui/select';

type Hit = { n: Person; m: { k: string; v: string } };
let activeIdx=-1, hits: Hit[]=[];
function search(){
  const term=q.value.trim().toLowerCase(); activeIdx=-1;
  if (!term){ view.matchSet=null; draw();
    if (isPhone() && document.activeElement===q){ results.innerHTML=`<button class="quick" data-q="add"><span class="idx">+</span><span class="n">Add someone by hand</span></button><button class="quick" data-q="import"><span class="idx">↓</span><span class="n">Import from contacts</span></button>${CFG?`<button class="quick" data-q="cloud"><span class="idx">→</span><span class="n">${cloud.on?'Your account':'Sign in to keep your map'}</span></button>`:''}`; results.hidden=false;
      results.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ results.hidden=true; q.blur(); if (b.dataset.q==='add') startNew(); else if (b.dataset.q==='cloud') cloudSheet(); else importContacts(); })); }
    else results.hidden=true; return; }
  hits = nodes.map(n=>({n,m:matchNode(n,term)})).filter((x): x is Hit=>!!x.m).sort((a,b)=>(a.m.k==='name'?0:1)-(b.m.k==='name'?0:1)||a.n.degree-b.n.degree).slice(0,40);
  view.matchSet = new Set(hits.map(h=>h.n.id)); hint.classList.add('gone');
  const exact = hits.some(h=>h.n.name.toLowerCase()===term); const addRow = (!exact && q.value.trim().length>=2) ? `<button class="add" data-add="1"><span class="idx">+</span><span class="n">Add “${esc(q.value.trim())}”</span><span class="m">as a new person, connected to you</span></button>` : '';
  results.innerHTML = (hits.length ? hits.slice(0,9).map((h,i)=>`<button data-i="${i}"><span class="idx">${i+1}</span><span class="n">${esc(h.n.name)}</span><span class="deg">${RING[h.n.degree].toLowerCase()}</span><span class="m">${h.m.k==='name'?esc(h.n.title+' · '+h.n.company+' · '+h.n.city):`${h.m.k} <b>${esc(h.m.v)}</b> · ${esc(h.n.company)}`}</span></button>`).join('')+(hits.length>9?`<div class="empty">${hits.length-9} more lit on the map</div>`:'') : `<div class="empty">Nobody in your network matches “${esc(q.value)}”.</div>`) + addRow;
  results.hidden=false; results.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ if (b.dataset.add) addPerson(q.value.trim()); else choose(hits[+b.dataset.i!].n); }));
  draw();
}
function choose(n: Person){ results.hidden=true; q.blur(); select(n); }
export function initSearch(){
q.addEventListener('input',search);
q.addEventListener('focus',()=>{ if(q.value.trim()) results.hidden=false; else search(); });
q.addEventListener('keydown',ev=>{ const bs=[...results.querySelectorAll('button')];
  if (ev.key==='ArrowDown'||ev.key==='ArrowUp'){ ev.preventDefault(); activeIdx=(activeIdx+(ev.key==='ArrowDown'?1:-1)+bs.length)%bs.length; bs.forEach((b,i)=>b.classList.toggle('active',i===activeIdx)); }
  else if (ev.key==='Enter'){ const b=bs[activeIdx<0?0:activeIdx]||bs[0]; if (b){ ev.preventDefault(); b.click(); } }
  else if (ev.key==='Escape'){ q.value=''; search(); q.blur(); } });
document.addEventListener('keydown',ev=>{ const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement&&document.activeElement.tagName) as string); if (ev.key==='/' && !typing){ ev.preventDefault(); q.focus(); } if (ev.key==='Escape' && document.activeElement!==q){ if (view.editing) cancelEdit(); else { select(null); setSug(null); } } });
document.addEventListener('click',ev=>{ const t=ev.target as Element; if (!t.closest('.search') && !t.closest('.results') && !t.closest('.w')) results.hidden=true; });
panelBody.addEventListener('click',ev=>{ const b=(ev.target as Element).closest<HTMLElement>('.w'); if (!b) return; select(null); q.value=b.dataset.q!; search(); q.focus(); });
}
