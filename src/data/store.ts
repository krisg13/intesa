// @ts-nocheck
import { CLOUD } from '@/config';
import { YOU, applyFields, links, lkey, nodes } from '@/model';

// ───────────────────────── your edits, kept in this browser ─────────────────────────
const STORE_KEY='lattice.edits.v1';
export let store={people:{},added:[],removed:[],linksAdded:[],linksRemoved:[],notes:{}};
export function saveStore(){ if (CLOUD) return; try{ localStorage.setItem(STORE_KEY,JSON.stringify(store)); }catch(e){} }
export const storeDirty = () => store.added.length||store.removed.length||store.linksAdded.length||store.linksRemoved.length||Object.keys(store.people).length||Object.keys(store.notes).length;
export function init_store_1(){
if (!CLOUD) try{ const s=JSON.parse(localStorage.getItem(STORE_KEY)||'null'); if (s&&typeof s==='object') for (const k in store) if (k in s) store[k]=s[k]; }catch(e){}
if (!CLOUD) {
(store.added||[]).forEach(p=>{ if (p&&p.id&&!nodes.some(n=>n.id===p.id)) nodes.push({ id:String(p.id), name:String(p.name||'Someone'), title:'', company:'', school:'', city:YOU.city, tags:[], degree:1, sources:['Added by you'], anchors:[] }); });
{ const removed=new Set(store.removed.map(String)); for (let i=nodes.length-1;i>=0;i--) if (removed.has(nodes[i].id)&&nodes[i]!==YOU) nodes.splice(i,1);
  const rm=new Set(store.linksRemoved.map(([a,b])=>lkey(a,b))); const have=new Set(links.map(l=>lkey(l.source,l.target))); const ids=new Set(nodes.map(n=>n.id));
  for (let i=links.length-1;i>=0;i--){ const l=links[i]; if (rm.has(lkey(l.source,l.target))||!ids.has(l.source)||!ids.has(l.target)) links.splice(i,1); }
  store.linksAdded.forEach(([a,b])=>{ if (ids.has(a)&&ids.has(b)&&a!==b&&!have.has(lkey(a,b))&&!rm.has(lkey(a,b))){ links.push({source:a,target:b}); have.add(lkey(a,b)); } }); }
nodes.forEach(n=>{ const e=store.people[n.id]; if (e&&typeof e==='object') applyFields(n,e); });
}
}
