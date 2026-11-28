// The search line: find people by any word, light them on the map, or start adding someone.
import { CFG } from '@/config';
import { cloud } from '@/data/cloud';
import { located } from '@/data/places';
import { draw } from '@/graph/draw';
import { RING, matchNode, nodes } from '@/model';
import { view } from '@/state';
import type { Person } from '@/types';
import { cloudSheet } from '@/ui/account';
import { importSheet } from '@/ui/contacts';
import { esc, hint, isPhone, panelBody, q, results } from '@/ui/dom';
import { addPerson, cancelEdit, startNew } from '@/ui/edit';
import { select, setSug } from '@/ui/select';

type Hit = { n: Person; m: { k: string; v: string } };
let activeIdx=-1, hits: Hit[]=[];
function search(){
  const term=q.value.trim().toLowerCase(); activeIdx=-1;
  if (!term){ view.matchSet=null; draw();
    if (isPhone() && document.activeElement===q){ results.innerHTML=`<button class="quick" data-q="add"><span class="idx">+</span><span class="n">Add someone by hand</span></button><button class="quick" data-q="import"><span class="idx">↓</span><span class="n">Bring people in</span></button>${CFG?`<button class="quick" data-q="cloud"><span class="idx">→</span><span class="n">${cloud.on?'Your account':'Sign in to keep your map'}</span></button>`:''}`; results.hidden=false;
      results.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ results.hidden=true; q.blur(); if (b.dataset.q==='add') startNew(); else if (b.dataset.q==='cloud') cloudSheet(); else importSheet(); })); }
    else results.hidden=true; return; }
  // People whose name matches come first; after that, A to Z, so a long list (everyone in a city) can be read down by eye.
  // Set when a city was tapped on Geography: list exactly the people that spot counts. It lapses as soon as the search line says anything else.
  const [pk,pt]=(q.dataset.place||'').split('\n'); const place = pk && pt===q.value ? pk : '';
  hits = place ? nodes.filter(n=>n.degree>0 && located(n.city)?.key===place).map(n=>({n,m:{k:'place',v:n.city}})).sort((a,b)=>a.n.name.localeCompare(b.n.name)) :
    nodes.map(n=>({n,m:matchNode(n,term)})).filter((x): x is Hit=>!!x.m).sort((a,b)=>(a.m.k==='name'?0:1)-(b.m.k==='name'?0:1)||a.n.name.localeCompare(b.n.name));
  view.matchSet = new Set(hits.map(h=>h.n.id)); hint.classList.add('gone');
  const exact = hits.some(h=>h.n.name.toLowerCase()===term); const addRow = (!place && !exact && q.value.trim().length>=2) ? `<button class="add" data-add="1"><span class="idx">+</span><span class="n">Add “${esc(q.value.trim())}”</span><span class="m">as a new person, connected to you</span></button>` : '';
  const SHOWN=120, count = hits.length>6 ? `<div class="empty tally">${hits.length} people${place?' in '+esc(q.value.trim()):''}${hits.some(h=>h.m.k==='name')&&hits.some(h=>h.m.k!=='name')?', names first':', A to Z'}</div>` : '';
  results.innerHTML = count + (hits.length ? hits.slice(0,SHOWN).map((h,i)=>`<button data-i="${i}"><span class="idx">${i+1}</span><span class="n">${esc(h.n.name)}</span><span class="deg">${RING[h.n.degree].toLowerCase()}</span><span class="m">${h.m.k==='place'?esc([h.n.title,h.n.company].filter(Boolean).join(' at ')):h.m.k==='name'?esc([h.n.title,h.n.company,h.n.city].filter(Boolean).join(' · ')):`${h.m.k} <b>${esc(h.m.v)}</b>${h.n.company?' · '+esc(h.n.company):''}`}</span></button>`).join('')+(hits.length>SHOWN?`<div class="empty">${hits.length-SHOWN} more lit on the map. Type more to narrow them.</div>`:'') : `<div class="empty">Nobody in your network matches “${esc(q.value)}”.</div>`) + addRow;
  results.hidden=false; results.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{ if (b.dataset.add) addPerson(q.value.trim()); else choose(hits[+b.dataset.i!].n); }));
  draw();
}
function choose(n: Person){ results.hidden=true; q.blur(); select(n); }
export function initSearch(){
q.addEventListener('input',ev=>{ if (ev.isTrusted) delete q.dataset.place; search(); });
q.addEventListener('focus',()=>{ if(q.value.trim()) results.hidden=false; else search(); });
q.addEventListener('keydown',ev=>{ const bs=[...results.querySelectorAll('button')];
  if (ev.key==='ArrowDown'||ev.key==='ArrowUp'){ ev.preventDefault(); activeIdx=(activeIdx+(ev.key==='ArrowDown'?1:-1)+bs.length)%bs.length; bs.forEach((b,i)=>b.classList.toggle('active',i===activeIdx)); }
  else if (ev.key==='Enter'){ const b=bs[activeIdx<0?0:activeIdx]||bs[0]; if (b){ ev.preventDefault(); b.click(); } }
  else if (ev.key==='Escape'){ q.value=''; search(); q.blur(); } });
document.addEventListener('keydown',ev=>{ const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement&&document.activeElement.tagName) as string); if (ev.key==='/' && !typing){ ev.preventDefault(); q.focus(); } if (ev.key==='Escape' && document.activeElement!==q){ if (view.editing) cancelEdit(); else { select(null); setSug(null); } } });
document.addEventListener('click',ev=>{ const t=ev.target as Element; if (!t.closest('.search') && !t.closest('.results') && !t.closest('.w')) results.hidden=true; });
panelBody.addEventListener('click',ev=>{ const b=(ev.target as Element).closest<HTMLElement>('.w'); if (!b) return; select(null); q.value=b.dataset.q!; search(); q.focus(); });
}
