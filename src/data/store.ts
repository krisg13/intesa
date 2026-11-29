// Edits made to the sample map, kept in this browser. Once signed in, the database is the record and this is unused.
import { CLOUD } from '@/config';
import { uuid } from '@/lib/id';
import { fromLegacy } from '@/lib/notes';
import { YOU, applyFields, asNode, links, lkey, nodes, sid, tie } from '@/model';
import type { Store } from '@/types';

const STORE_KEY='lattice.edits.v1';
export const store: Store={people:{},added:[],removed:[],linksAdded:[],linksRemoved:[],notebook:[],todos:[]};
export function saveStore(){ if (CLOUD) return; try{ localStorage.setItem(STORE_KEY,JSON.stringify(store)); }catch(e){} }
export const storeDirty = () => store.added.length||store.removed.length||store.linksAdded.length||store.linksRemoved.length||Object.keys(store.people).length||store.notebook.length||store.todos.length;

/** Read the saved edits and replay them over the sample: people added and removed, ties added and removed, fields changed. */
export function restoreLocalEdits(){
  try{ const s=JSON.parse(localStorage.getItem(STORE_KEY)||'null'); if (s&&typeof s==='object'){ for (const k of Object.keys(store) as (keyof Store)[]) if (k in s) (store[k] as unknown)=s[k];
    if (!Array.isArray(s.notebook) && s.notes && typeof s.notes==='object') store.notebook=fromLegacy(s.notes,new Date(),uuid); } }catch(e){}   // notes from before they could link several people
  if (!Array.isArray(store.notebook)) store.notebook=[];
  if (!Array.isArray(store.todos)) store.todos=[];
  (store.added||[]).forEach(p=>{ if (p&&p.id&&!nodes.some(n=>n.id===p.id)) nodes.push(asNode({ id:String(p.id), name:String(p.name||'Someone'), title:'', company:'', school:'', city:YOU.city, tags:[], degree:1, sources:['Added by you'], anchors:[] })); });
  { const removed=new Set(store.removed.map(String)); for (let i=nodes.length-1;i>=0;i--) if (removed.has(nodes[i].id)&&nodes[i]!==YOU) nodes.splice(i,1);
    const rm=new Set(store.linksRemoved.map(([a,b])=>lkey(a,b))); const have=new Set(links.map(l=>lkey(sid(l.source),sid(l.target)))); const ids=new Set(nodes.map(n=>n.id));
    for (let i=links.length-1;i>=0;i--){ const l=links[i]; if (rm.has(lkey(sid(l.source),sid(l.target)))||!ids.has(sid(l.source))||!ids.has(sid(l.target))) links.splice(i,1); }
    store.linksAdded.forEach(([a,b])=>{ if (ids.has(a)&&ids.has(b)&&a!==b&&!have.has(lkey(a,b))&&!rm.has(lkey(a,b))){ links.push(tie(a,b)); have.add(lkey(a,b)); } }); }
  nodes.forEach(n=>{ const e=store.people[n.id]; if (e&&typeof e==='object') applyFields(n,e); });
}
