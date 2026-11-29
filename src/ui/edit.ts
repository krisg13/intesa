// Adding, changing and removing people: the form, its working copy, and what a save does to the map.
import type { ForceLink } from 'd3-force';
import { CLOUD } from '@/config';
import { cityOptions, schoolOptions, tidyCity } from '@/data/places';
import { cloud } from '@/data/cloud';
import { addNote, unlinkPerson } from '@/data/notes';
import { unlinkTodos } from '@/data/todos';
import { saveStore, store, storeDirty } from '@/data/store';
import { draw } from '@/graph/draw';
import { placeGeo } from '@/graph/geo';
import { sim } from '@/graph/sim';
import { uuid } from '@/lib/id';
import { R } from '@/lib/random';
import { PF, RING, YOU, adj, bfs, byId, describeTies, links, lkey, nodes, personRecord, rebuildIndex, sid, tie, weighLinks } from '@/model';
import { canListen } from '@/native';
import { view } from '@/state';
import type { Draft, Field, Link, Person } from '@/types';
import { anyPanelOpen, el, esc, field, hint, listPanel, page, panel, panelBody, q, results, scrimR, sheet, syncEmpty } from '@/ui/dom';
import { renderList } from '@/ui/list';
import { refreshNotes } from '@/ui/notes';
import { renderPanel } from '@/ui/panel';
import { select, setSug } from '@/ui/select';
import { applyUtterance, listen, stopListening } from '@/voice/voice';

const ord = (d: number) => RING[d]||'';
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])].sort();
/** Refill the form's autocomplete lists from what is on the map. */
export function fillLists(){
  const dl=(id: string, arr: string[])=>{ el(id).innerHTML=arr.map(v=>`<option value="${esc(v)}">`).join(''); };
  // Until something is typed, the cities and schools already on your map; then the full lists take over (suggestFor, below).
  dl('dlCity',uniq(nodes.map(n=>n.city))); dl('dlCompany',uniq(nodes.map(n=>n.company))); dl('dlSchool',uniq(nodes.map(n=>n.school)));
  dl('dlPeople',nodes.filter(n=>n!==view.editing).map(n=>n.name).sort()); dl('dlPlaces',uniq(nodes.map(n=>n.where)));
}
/** As a city or school is typed, offer the closest matches: first the ones already on your map, then the full list. */
function suggestFor(input: HTMLInputElement){
  const id=input.getAttribute('list'); if (id!=='dlCity' && id!=='dlSchool') return;
  const typed=input.value.trim().toLowerCase(); const city=id==='dlCity';
  const mine=uniq(nodes.map(n=>city?n.city:n.school)).filter(v=>!typed || v.toLowerCase().includes(typed));
  const more=typed ? (city?cityOptions(input.value):schoolOptions(input.value)) : [];
  const seen=new Set<string>(); const all=[...mine.slice(0,4),...more].filter(v=>{ const k=v.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0,10);
  el(id).innerHTML=all.map(v=>`<option value="${esc(v)}">`).join('');
}
export function updateStats(){
  const c=[0,0,0,0]; nodes.forEach(n=>c[n.degree]++);
  el('stats').innerHTML = `<b>${nodes.length-1}</b> people: <b>${c[1]}</b> you know, <b>${c[2]}</b> seen beside them, <b>${c[3]}</b> only mentioned. <b>${links.length}</b> ties.<br><em>${CLOUD?(cloud.on?'Your map, kept in sync.':'Loading your map…'):storeDirty()?'Sample data, with your edits.':'Sample data.'}</em>`;
  document.querySelector('.wordmark small')!.textContent = `your network, ${nodes.length-1} people`;
}
/** People or ties changed: recompute what depends on them and let the map resettle. */
export function graphChanged(){
  rebuildIndex(); describeTies(); weighLinks();
  sim.nodes(nodes); (sim.force('link') as ForceLink<Person, Link>).links(links); sim.alpha(.5).restart();
  updateStats(); fillLists(); if (!listPanel.hidden) renderList(); refreshNotes();
}
function recordLink(a: string, b: string, added: boolean){
  const k=lkey(a,b); const drop=(arr: [string, string][])=>{ const i=arr.findIndex(([x,y])=>lkey(x,y)===k); if (i>=0) arr.splice(i,1); };
  if (added){ drop(store.linksRemoved); if (!store.linksAdded.some(([x,y])=>lkey(x,y)===k)) store.linksAdded.push([a,b]); }
  else { drop(store.linksAdded); if (!store.linksRemoved.some(([x,y])=>lkey(x,y)===k)) store.linksRemoved.push([a,b]); }
  cloud.tie(a,b,added);
}
export function startEdit(n: Person){
  sheet('full'); view.editing=n; const d={ tags:[...n.tags], ring:n.ring||1, links:new Set(adj.get(n.id)||[]) } as Draft; PF.forEach(k=>{ d[k]=n[k]||''; }); view.draft=d;
  fillLists(); renderEdit(n); const first=panelBody.querySelector('input'); if (first) first.focus();
}
export function renderEdit(n: Person){
  const d=view.draft!, isYou=n===YOU;
  const conns=[...d.links].map(id=>byId.get(id)).filter((p): p is Person=>!!p).sort((a,b)=>a.degree-b.degree||a.name.localeCompare(b.name));
  const dict = (n.isNew && view.dictate) ? `<div class="dictate"><p class="status${view.dictate.listening?' live':''}">${esc(view.dictate.status||'')}</p><textarea class="heard" rows="2" placeholder="Met Maya Chen last night at SXSW with Nadia Rao. She works at Notion and is interesting because she ran design systems at Figma." aria-label="What you said">${esc(view.dictate.text||'')}</textarea><div class="acts">${canListen?`<button type="button" class="act" id="againBtn">${view.dictate.listening?'Stop listening':'Listen again'}</button>`:''}<button type="button" class="act" id="parseBtn">Fill in from this</button></div></div>` : '';
  panelBody.innerHTML = `<form class="edit" autocomplete="off">${dict}
    ${isYou?`<h2>You</h2>`:`<input class="name" name="name" value="${esc(d.name)}" placeholder="Name" aria-label="Name" required>`}
    <label><span>Title</span><input name="title" value="${esc(d.title)}" placeholder="Role"></label>
    <label><span>Company</span><input name="company" list="dlCompany" value="${esc(d.company)}"></label>
    <label><span>City</span><input name="city" list="dlCity" value="${esc(d.city)}"></label>
    <label><span>School</span><input name="school" list="dlSchool" value="${esc(d.school)}"></label>
    <label><span>Interests</span><input name="tags" value="${esc(d.tags.join(', '))}" placeholder="Comma separated"></label>
    ${isYou?'':`<label><span>Relationship</span><select name="ring">${[1,2,3].map(r=>`<option value="${r}"${d.ring===r?' selected':''}>${RING[r]}${r===1?' · you have met or messaged':r===2?' · seen on threads or invites':' · only mentioned'}</option>`).join('')}</select></label>`}
    <section><h3>Reach</h3>
      <label><span>Work email</span><input name="workEmail" type="email" value="${esc(d.workEmail)}" placeholder="Optional"></label>
      <label><span>Personal email</span><input name="personalEmail" type="email" value="${esc(d.personalEmail)}" placeholder="Optional"></label>
      <label><span>Phone</span><input name="phone" type="tel" value="${esc(d.phone)}" placeholder="Optional"></label>
      <label><span>LinkedIn</span><input name="linkedin" value="${esc(d.linkedin)}" placeholder="URL or handle"></label>
      <label><span>Facebook</span><input name="facebook" value="${esc(d.facebook)}" placeholder="URL or handle"></label>
      <label><span>Instagram</span><input name="instagram" value="${esc(d.instagram)}" placeholder="URL or handle"></label>
      <label><span>X</span><input name="xhandle" value="${esc(d.xhandle)}" placeholder="URL or handle"></label>
    </section>
    <section><h3>How you're connected</h3>
      <label><span>Where</span><input name="where" list="dlPlaces" value="${esc(d.where)}" placeholder="A place or event: SXSW, a wedding, the gym"></label>
      <label><span>When</span><input name="when" value="${esc(d.when)}" placeholder="Mar 2026"></label>
      <p class="note" style="margin:14px 0 4px"><span style="font-family:var(--num);font-size:10px;letter-spacing:.1em;text-transform:uppercase">Through</span></p>
      ${conns.map(c=>`<div class="conn"><span>${esc(c.name)}<span class="d">${ord(c.degree)}</span></span><button type="button" class="x" data-unlink="${c.id}" aria-label="Remove connection">×</button></div>`).join('')||`<p class="note">Nobody yet. Connect them to someone below.</p>`}
      <label style="margin-top:12px"><span>Add</span><input name="link" list="dlPeople" placeholder="Type a name, press return"></label>
    </section>
    ${d.note&&d.note.t?`<section><h3>Notes</h3><p class="note">Will be saved as a ${esc(d.note.k.toLowerCase())} note: “${esc(d.note.t)}”</p></section>`:''}
    <div class="acts"><button type="submit" class="act save">Save</button><button type="button" class="act cancel">Cancel</button>${(isYou||n.isNew)?'':`<button type="button" class="act rm">Remove from map</button>`}</div>
  </form>`;
  const f=panelBody.querySelector<HTMLFormElement>('form')!;
  const read=()=>{ for (const k of PF){ const inp=field(f,k); if (inp) d[k]=inp.value.trim(); } if (field(f,'ring')) d.ring=+field(f,'ring').value||1; d.tags=field(f,'tags').value.split(',').map(s=>s.trim()).filter(Boolean); };
  const heard=f.querySelector<HTMLTextAreaElement>('.heard'); if (heard){
    const grow=()=>{ heard.style.height='auto'; heard.style.height=(heard.scrollHeight+2)+'px'; }; grow();
    heard.addEventListener('input',()=>{ view.dictate!.text=heard.value; grow(); });
    heard.addEventListener('keydown',ev=>{ if (ev.key==='Enter' && !ev.shiftKey){ ev.preventDefault(); read(); applyUtterance(heard.value); } });
    f.querySelector('#parseBtn')!.addEventListener('click',()=>{ read(); applyUtterance(heard.value); });
    const ag=f.querySelector('#againBtn'); if (ag) ag.addEventListener('click',()=>{ read(); if (view.dictate!.listening) stopListening(); else listen(); });
  }
  f.addEventListener('submit',ev=>{ ev.preventDefault(); read(); if (!isYou && !d.name) { field(f,'name').focus(); return; } commitEdit(n); });
  f.querySelector('.cancel')!.addEventListener('click',cancelEdit);
  const rm=f.querySelector('.rm'); if (rm) rm.addEventListener('click',()=>{ if (!rm.classList.contains('armed')){ rm.classList.add('armed'); rm.textContent='Click again to remove'; return; } removePerson(n); });
  const linkBox=()=>panelBody.querySelector<HTMLInputElement>('[name=link]')!;
  f.querySelectorAll<HTMLElement>('[data-unlink]').forEach(b=>b.addEventListener('click',()=>{ read(); d.links.delete(b.dataset.unlink!); renderEdit(n); field(f,'link') && linkBox().focus(); }));
  const li=field(f,'link');
  const tryLink=()=>{ const v=li.value.trim().toLowerCase(); if (!v) return; const m=nodes.find(p=>p!==n&&p.name.toLowerCase()===v)||nodes.find(p=>p!==n&&p.name.toLowerCase().startsWith(v)); if (!m) return; read(); d.links.add(m.id); renderEdit(n); linkBox().focus(); };
  li.addEventListener('keydown',ev=>{ if (ev.key==='Enter'){ ev.preventDefault(); tryLink(); } });
  li.addEventListener('change',tryLink);
}
export function cancelEdit(){ const n=view.editing; view.editing=null; view.draft=null; view.dictate=null; stopListening(); setFocus(false); if (!n) return; if (n.isNew) select(null); else renderPanel(n, bfs(YOU,n)||[n]); }
function commitEdit(n: Person){
  const d=view.draft!;
  if (n.isNew){ delete n.isNew; n.born=performance.now(); n.life=0; n.hs=1; n.x=YOU.x+(R()-.5)*90; n.y=YOU.y+(R()-.5)*90; nodes.push(n); store.added.push({id:n.id,name:d.name}); }
  PF.forEach(k=>{ if (!(k==='name'&&n===YOU)) n[k]=d[k]||''; }); n.city=tidyCity(n.city); n.tags=d.tags; if (n!==YOU) n.ring=d.ring||n.ring||1;
  store.people[n.id]=personRecord(n); if (n===YOU) cloud.saveProfile(); else cloud.savePerson(n);
  const a=store.added.find(x=>x&&x.id===n.id); if (a) a.name=n.name;
  if (n!==YOU){ if (n.ring===1) d.links.add('you'); else d.links.delete('you'); }
  const before=new Set(adj.get(n.id)||[]);
  for (const id of d.links) if (!before.has(id)&&byId.has(id)){ links.push(tie(n.id,id)); recordLink(n.id,id,true); }
  for (const id of before) if (!d.links.has(id)){ const i=links.findIndex(l=>lkey(sid(l.source),sid(l.target))===lkey(n.id,id)); if (i>=0) links.splice(i,1); recordLink(n.id,id,false); }
  placeGeo(n); view.editing=null; view.draft=null; view.dictate=null; stopListening(); setFocus(false); saveStore(); graphChanged();
  if (d.note && d.note.t) addNote({ body:d.note.t, kind:d.note.k, people:[n.id] });
  select(n);
}
function removePerson(n: Person){
  if (n===YOU) return;
  const i=nodes.indexOf(n); if (i>=0) nodes.splice(i,1);
  for (let j=links.length-1;j>=0;j--){ const l=links[j]; if (sid(l.source)===n.id||sid(l.target)===n.id) links.splice(j,1); }
  const ai=store.added.findIndex(x=>x&&x.id===n.id); if (ai>=0) store.added.splice(ai,1); else if (!store.removed.includes(n.id)) store.removed.push(n.id);
  delete store.people[n.id]; unlinkPerson(n.id); unlinkTodos(n.id); store.linksAdded=store.linksAdded.filter(([a,b])=>a!==n.id&&b!==n.id); store.linksRemoved=store.linksRemoved.filter(([a,b])=>a!==n.id&&b!==n.id); cloud.removePerson(n.id);
  view.editing=null; view.draft=null; view.hover=null; saveStore(); graphChanged(); select(null);
}
// Random enough that a thousand people brought in within one instant never share an id.
const newId = () => CLOUD ? uuid() : 'u'+uuid().replace(/-/g,'').slice(0,16);
/** What is known about someone at the moment they are added. */
/** `city` left out means "where you are", the likeliest place for someone added by hand; an import passes what the card says, even if blank. */
export interface NewPerson { name?: string; email?: string; phone?: string; company?: string; title?: string; city?: string; linkedin?: string; sources?: string[];
  school?: string; workEmail?: string; where?: string; when?: string; tags?: string[];
  /** 1, the default, is someone you know and ties them to you; 3 is someone only mentioned, tied to nobody yet. */
  ring?: number }
function blankPerson(f: NewPerson={}): Person { const p={ id:newId(), name:f.name||'', tags:[], degree:1, ring:1, sources:f.sources||['Added by you'], anchors:[], born:performance.now(), life:0, hs:1 } as unknown as Person; PF.forEach(k=>{ if (!(k in p)) p[k]=''; }); p.city=f.city!==undefined?f.city:YOU.city; p.personalEmail=f.email||''; p.phone=f.phone||''; p.company=f.company||''; p.title=f.title||''; p.linkedin=f.linkedin||'';
  p.school=f.school||''; p.workEmail=f.workEmail||''; p.where=f.where||''; p.when=f.when||''; if (f.tags) p.tags=[...f.tags]; if (f.ring&&f.ring>1){ p.ring=f.ring; p.degree=f.ring; }
  return p; }
/** Put a new person on the map, tied to you. `bulk` leaves the saving to the caller, who writes everyone at once (cloud.savePeople). */
export function createPerson(f: NewPerson, bulk=false){
  const p=blankPerson(f); p.x=YOU.x+(R()-.5)*90; p.y=YOU.y+(R()-.5)*90; placeGeo(p);
  const mine=p.ring===1; nodes.push(p); if (mine) links.push(tie('you',p.id)); store.added.push({id:p.id,name:p.name});
  if (bulk){ if (mine) store.linksAdded.push(['you',p.id]); } else { cloud.savePerson(p); if (mine) recordLink('you',p.id,true); }
  if (p.personalEmail||p.workEmail||p.phone||p.company||p.title||p.linkedin||p.school||p.where||p.when||p.tags.length||!mine||f.city!==undefined) store.people[p.id]=personRecord(p);
  return p;
}
/** Record that two people on the map know each other. False if they already did, or either is not there. Call graphChanged afterwards. */
export function connect(a: string, b: string): boolean {
  if (a===b||!nodes.some(n=>n.id===a)||!nodes.some(n=>n.id===b)||links.some(l=>lkey(sid(l.source),sid(l.target))===lkey(a,b))) return false;
  links.push(tie(a,b)); recordLink(a,b,true); return true;
}
/** Change what is known about someone already on the map. Call graphChanged afterwards. */
export function amend(n: Person, set: Partial<Record<Field, string>>, addTags: string[]=[]){
  for (const k of PF) if (k!=='name' && set[k]!==undefined) n[k]=set[k]!;
  if (set.city!==undefined){ n.city=tidyCity(n.city); placeGeo(n); }
  for (const t of addTags) if (!n.tags.includes(t)) n.tags=[...n.tags,t];
  store.people[n.id]=personRecord(n); if (n===YOU) cloud.saveProfile(); else cloud.savePerson(n);
}
export function addPerson(name: string){
  name=(name||'').trim(); if (!name) return;
  const p=createPerson({name}); saveStore(); graphChanged();
  results.hidden=true; q.value=''; view.matchSet=null; q.blur(); select(p); startEdit(p); setFocus(true);
}
/** Focus mode: the form takes the whole screen and the map steps back. */
export function setFocus(on: boolean){ document.body.classList.toggle('focusing',on); el('scrimFull').classList.toggle('on',on); panel.classList.toggle('center',on); if (on) scrimR.classList.remove('on'); sheet(on?'full':(anyPanelOpen()?'peek':null)); }
export function startNew(){ setFocus(true);
  results.hidden=true; q.value=''; view.matchSet=null; setSug(null); view.selected=null; view.pathNodes=new Set(); view.pathLinks=new Set(); view.pathIdx=new Map(); view.pathSeq=[]; hint.classList.add('gone');
  const tmp=blankPerson(); tmp.isNew=true; view.editing=tmp;
  const d={ tags:[], ring:1, links:new Set(['you']) } as unknown as Draft; PF.forEach(k=>{ d[k]=''; }); d.city=YOU.city; view.draft=d;
  fillLists(); panel.hidden=false; scrimR.classList.add('on'); syncEmpty(); page.scrollTop=0; renderEdit(tmp); const first=panelBody.querySelector('input'); if (first) first.focus(); draw();
}
export function initEdit(){
  document.addEventListener('input',ev=>{ if (ev.target instanceof HTMLInputElement) suggestFor(ev.target); });
  document.addEventListener('focusin',ev=>{ if (ev.target instanceof HTMLInputElement) suggestFor(ev.target); });
  el('addNew').addEventListener('click',startNew);
}
