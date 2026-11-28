// @ts-nocheck
import { R } from '@/lib/random';

export const YOU = { id:'you', name:'You', title:'', company:'', school:'Michigan', city:'Austin', tags:['venture','cycling','fintech'], degree:0, sources:[] };
export const nodes = [YOU];
export const links = [];
export const PF=['name','title','company','city','school','workEmail','personalEmail','phone','linkedin','facebook','instagram','xhandle','where','when'];
export const KINDS=['Conversation','Family','Background','Fact','Other'];
export const lkey=(a,b)=>[a,b].sort().join('|');
export const sid=x=>(x&&typeof x==='object')?x.id:x;
export function applyFields(n,e){ if (typeof e.email==='string' && !e.workEmail) e.workEmail=e.email; for (const k of PF) if (typeof e[k]==='string' && !(k==='name'&&n===YOU)) n[k]=e[k]; if (Array.isArray(e.tags)) n.tags=e.tags.filter(t=>typeof t==='string'); if ([1,2,3].includes(e.ring) && n!==YOU) n.ring=e.ring; }
export const byId = new Map(), adj = new Map();
export function rebuildIndex(){
  byId.clear(); adj.clear(); nodes.forEach(n=>{ byId.set(n.id,n); adj.set(n.id,new Set()); });
  links.forEach(l=>{ const a=adj.get(sid(l.source)), b=adj.get(sid(l.target)); if (a&&b){ a.add(sid(l.target)); b.add(sid(l.source)); } });
  const dist=new Map([['you',0]]), q=['you']; while(q.length){ const id=q.shift(); for (const nb of adj.get(id)) if (!dist.has(nb)){ dist.set(nb,dist.get(id)+1); q.push(nb); } }
  nodes.forEach(n=>{ n.deg = adj.get(n.id).size; if (n!==YOU && !n.ring) n.ring = Math.min(3, dist.get(n.id)||3); n.degree = n===YOU ? 0 : n.ring; });
}
export function shared(a,b){
  const out=[]; if (a.company&&a.company===b.company) out.push({k:'company',v:a.company,w:3});
  if (a.school&&a.school===b.school) out.push({k:'school',v:a.school,w:2});
  if (a.city&&a.city===b.city) out.push({k:'city',v:a.city,w:1});
  a.tags.filter(t=>b.tags.includes(t)).forEach(t=>out.push({k:'tag',v:t,w:1.5}));
  return out;
}
export const RING = ['', 'Direct', 'Seen', 'Mentioned'];
function provenance(n){
  if (n.degree===0) return 'The centre of the map.';
  const v=n.via, who=v&&byId.get(v.id);
  const at = n.where ? ` · met at ${n.where}${n.when?', '+n.when:''}` : '';
  if (n.degree===1){ if (n.where) return `Direct${at}${n.emailCount?` · ${n.emailCount} emails`:''}`; if (n.emailCount) return `Direct · ${n.emailCount} emails, last ${n.lastContact}`; if (!who) return 'Direct · added by you';
    return 'Direct · first ' + (v.how==='cc' ? `cc’d with ${who.name}` : v.how==='invite' ? `on a calendar invite with ${who.name}` : v.how==='group' ? `in a group text with ${who.name}` : v.how==='note' ? `in your note on ${who.name}` : v.how==='intro' ? `an intro from ${who.name}` : `mentioned by ${who.name}`); }
  if (n.degree===2){ if (!who) return 'Seen · added by you'+at;
    return v.how==='cc' ? `Seen · cc’d with ${who.name} on ${v.n} thread${v.n>1?'s':''}, last ${v.last}` : v.how==='invite' ? `Seen · on ${v.n} calendar invite${v.n>1?'s':''} with ${who.name}, last ${v.last}` : `Seen · in a group text with ${who.name}, last ${v.last}`; }
  if (!who) return 'Mentioned · added by you';
  return v.how==='note' ? `Mentioned · in your note on ${who.name}: “${v.q}”` : v.how==='intro' ? `Mentioned · ${who.name} offered an intro, ${v.last}` : `Mentioned · ${who.name} calls them “${v.q}”`;
}
export function reason(a,b){
  const m = (a.via&&a.via.id===b.id) ? a : (b.via&&b.via.id===a.id) ? b : null;
  if (m){ const v=m.via; return v.how==='cc' ? `Cc’d together on ${v.n} thread${v.n>1?'s':''}` : v.how==='invite' ? `${v.n} shared calendar invite${v.n>1?'s':''}` : v.how==='group' ? 'Same group text' : v.how==='note' ? 'Mentioned in your note' : v.how==='intro' ? 'Offered an intro' : 'Mentioned in conversation'; }
  const s = shared(a,b); if (!s.length) return 'Met through mutual events';
  const f = s[0]; return f.k==='company'?`Colleagues at ${f.v}`:f.k==='school'?`${f.v} classmates`:f.k==='city'?`Both based in ${f.v}`:`Both into ${f.v}`;
}
export function weighLinks(){ links.forEach(l=>{ const a=byId.get(sid(l.source)), b=byId.get(sid(l.target)); const f = a.degree===0?b:b.degree===0?a:null; l.w = f ? .5+Math.log2(f.emailCount||8)/4 : .8; }); }
const T0 = performance.now();
export const suggestions = [];
export function buildSuggestions(){
  suggestions.length=0; const pool = nodes.filter(n=>n.degree>0&&n.degree<3);
  for (let i=0;i<pool.length;i++) for (let j=i+1;j<pool.length;j++){
    const a=pool[i], b=pool[j]; if (adj.get(a.id).has(b.id)) continue;
    const s = shared(a,b); const score = s.reduce((t,x)=>t+x.w,0);
    if (s.length>=2 && score>=3.5) suggestions.push({a,b,s,score});
  }
  suggestions.sort((x,y)=>y.score-x.score); suggestions.length = Math.min(suggestions.length, 10);
}
export const radius = n => n.degree===0?13:n.degree===1?6.5+Math.min(4,n.deg*.35):n.degree===2?4.2+Math.min(2,n.deg*.4):3.2;
export function bfs(from,to){
  if (!to) return null; const prev=new Map([[from.id,null]]); const q=[from.id];
  while(q.length){ const id=q.shift(); if (id===to.id) break; for (const nb of adj.get(id)) if(!prev.has(nb)){ prev.set(nb,id); q.push(nb);} }
  if (!prev.has(to.id)) return null; const path=[]; let cur=to.id; while(cur){ path.unshift(byId.get(cur)); cur=prev.get(cur); } return path;
}
export function linkBetween(a,b){ return links.find(l=>(l.source===a&&l.target===b)||(l.source===b&&l.target===a)); }
export function matchNode(n,term){
  if (n.degree===0) return null;
  const fields=[['name',n.name],['company',n.company],['school',n.school],['city',n.city],['place',n.where],['title',n.title],...n.tags.map(t=>['interest',t])];
  for (const [k,v] of fields) if (v && v.toLowerCase().includes(term)) return {k,v};
  return null;
}
export function personRecord(n){ const r={ tags:n.tags, ring:n.ring||1 }; PF.forEach(k=>r[k]=n[k]||''); return r; }
// what the recogniser should expect: the people, companies and places already on the map, nearest first
export function listenTerms(){ const out=[], seen=new Set(); const add=v=>{ v=(v||'').trim(); if (v && !seen.has(v.toLowerCase())){ seen.add(v.toLowerCase()); out.push(v); } };
  nodes.filter(n=>n.degree===1).forEach(n=>add(n.name)); nodes.filter(n=>n.degree===2).forEach(n=>add(n.name));
  nodes.forEach(n=>{ add(n.company); add(n.where); }); nodes.forEach(n=>{ add(n.school); add(n.city); }); return out.slice(0,100); }
export function init_model_1(){
rebuildIndex();
links.forEach(l=>{ l.reason = reason(byId.get(l.source), byId.get(l.target)); });
}
export function init_model_2(){
weighLinks();
nodes.forEach(n=>{ n.born = T0 + 200 + n.degree*450 + R()*600; n.life = 0; n.hs = 1; });
buildSuggestions();
}
