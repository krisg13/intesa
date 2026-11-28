// The map itself: you, the people around you, the ties between them, and what can be worked out from those alone.
// Nothing here touches the page, so all of it can be tested on its own.
import { R } from '@/lib/random';
import type { Field, Link, Person, PersonData, PersonRecord, Shared, Suggestion } from '@/types';

export const asNode = (p: PersonData): Person => p as Person;
/** A new tie, holding ids until the simulation swaps in the people (see Link). */
export const tie = (a: string, b: string): Link => ({ source: a, target: b } as unknown as Link);

export const YOU: Person = asNode({ id:'you', name:'You', title:'', company:'', school:'Michigan', city:'Austin', tags:['venture','cycling','fintech'], degree:0, sources:[] });
export const nodes: Person[] = [YOU];
export const links: Link[] = [];
export const PF: readonly Field[] = ['name','title','company','city','school','workEmail','personalEmail','phone','linkedin','facebook','instagram','xhandle','where','when'];
export const KINDS = ['Conversation','Family','Background','Fact','Other'];
export const RING = ['', 'Direct', 'Seen', 'Mentioned'];
export const lkey = (a: string, b: string) => [a,b].sort().join('|');
export const sid = (x: Person | string): string => (x && typeof x==='object') ? x.id : x;

export function applyFields(n: Person, e: Partial<PersonRecord> & { email?: unknown }){
  if (typeof e.email==='string' && !e.workEmail) e.workEmail=e.email;
  for (const k of PF){ const v=e[k]; if (typeof v==='string' && !(k==='name'&&n===YOU)) n[k]=v; }
  if (Array.isArray(e.tags)) n.tags=e.tags.filter(t=>typeof t==='string');
  if ([1,2,3].includes(e.ring as number) && n!==YOU) n.ring=e.ring;
}

export const byId = new Map<string, Person>(), adj = new Map<string, Set<string>>();
/** Rebuild the lookups, and from them each person's ring and how many ties they have. */
export function rebuildIndex(){
  byId.clear(); adj.clear(); nodes.forEach(n=>{ byId.set(n.id,n); adj.set(n.id,new Set()); });
  links.forEach(l=>{ const a=adj.get(sid(l.source)), b=adj.get(sid(l.target)); if (a&&b){ a.add(sid(l.target)); b.add(sid(l.source)); } });
  const dist=new Map<string, number>([['you',0]]), q=['you']; while(q.length){ const id=q.shift()!; for (const nb of adj.get(id)!) if (!dist.has(nb)){ dist.set(nb,dist.get(id)!+1); q.push(nb); } }
  nodes.forEach(n=>{ n.deg = adj.get(n.id)!.size; if (n!==YOU && !n.ring) n.ring = Math.min(3, dist.get(n.id)||3); n.degree = n===YOU ? 0 : n.ring!; });
}

/** What two people have in common, weighted. */
export function shared(a: Person, b: Person): Shared[] {
  const out: Shared[]=[]; if (a.company&&a.company===b.company) out.push({k:'company',v:a.company,w:3});
  if (a.school&&a.school===b.school) out.push({k:'school',v:a.school,w:2});
  if (a.city&&a.city===b.city) out.push({k:'city',v:a.city,w:1});
  a.tags.filter(t=>b.tags.includes(t)).forEach(t=>out.push({k:'tag',v:t,w:1.5}));
  return out;
}
/** Why a tie exists, in a few words. */
export function reason(a: Person, b: Person): string {
  const m = (a.via&&a.via.id===b.id) ? a : (b.via&&b.via.id===a.id) ? b : null;
  if (m){ const v=m.via!; return v.how==='cc' ? `Cc’d together on ${v.n} thread${v.n!>1?'s':''}` : v.how==='invite' ? `${v.n} shared calendar invite${v.n!>1?'s':''}` : v.how==='group' ? 'Same group text' : v.how==='note' ? 'Mentioned in your note' : v.how==='intro' ? 'Offered an intro' : 'Mentioned in conversation'; }
  const s = shared(a,b); if (!s.length) return 'Met through mutual events';
  const f = s[0]; return f.k==='company'?`Colleagues at ${f.v}`:f.k==='school'?`${f.v} classmates`:f.k==='city'?`Both based in ${f.v}`:`Both into ${f.v}`;
}
export function describeTies(){ links.forEach(l=>{ l.reason = reason(byId.get(sid(l.source))!, byId.get(sid(l.target))!); }); }
export function weighLinks(){ links.forEach(l=>{ const a=byId.get(sid(l.source))!, b=byId.get(sid(l.target))!; const f = a.degree===0?b:b.degree===0?a:null; l.w = f ? .5+Math.log2(f.emailCount||8)/4 : .8; }); }
/** People appear ring by ring when the map first draws. */
export function stampBirth(){ const T0 = performance.now(); nodes.forEach(n=>{ n.born = T0 + 200 + n.degree*450 + R()*600; n.life = 0; n.hs = 1; }); }

export const suggestions: Suggestion[] = [];
/** Pairs who have never been introduced but share enough ground that they should be. */
export function buildSuggestions(){
  suggestions.length=0; const pool = nodes.filter(n=>n.degree>0&&n.degree<3);
  for (let i=0;i<pool.length;i++) for (let j=i+1;j<pool.length;j++){
    const a=pool[i], b=pool[j]; if (adj.get(a.id)!.has(b.id)) continue;
    const s = shared(a,b); const score = s.reduce((t,x)=>t+x.w,0);
    if (s.length>=2 && score>=3.5) suggestions.push({a,b,s,score});
  }
  suggestions.sort((x,y)=>y.score-x.score); suggestions.length = Math.min(suggestions.length, 10);
}
export const radius = (n: Person) => n.degree===0?13:n.degree===1?6.5+Math.min(4,n.deg*.35):n.degree===2?4.2+Math.min(2,n.deg*.4):3.2;

/** The shortest chain of people from one to another, or null if there is none. */
export function bfs(from: Person, to: Person | null): Person[] | null {
  if (!to) return null; const prev=new Map<string, string | null>([[from.id,null]]); const q=[from.id];
  while(q.length){ const id=q.shift()!; if (id===to.id) break; for (const nb of adj.get(id)!) if(!prev.has(nb)){ prev.set(nb,id); q.push(nb);} }
  if (!prev.has(to.id)) return null; const path: Person[]=[]; let cur: string | null | undefined=to.id; while(cur){ path.unshift(byId.get(cur)!); cur=prev.get(cur); } return path;
}
export function linkBetween(a: Person, b: Person){ return links.find(l=>(l.source===a&&l.target===b)||(l.source===b&&l.target===a)); }

export function matchNode(n: Person, term: string): { k: string; v: string } | null {
  if (n.degree===0) return null;
  const fields: [string, string | undefined][]=[['name',n.name],['company',n.company],['school',n.school],['city',n.city],['place',n.where],['title',n.title],...n.tags.map(t=>['interest',t] as [string, string])];
  for (const [k,v] of fields) if (v && v.toLowerCase().includes(term)) return {k,v};
  return null;
}
/** Find someone by a spoken or typed name: the full name, then a leading part, then a first name if only one person has it. */
export function findPerson(name: string, except: Person | null = null): Person | null {
  if (!name) return null; const v=name.toLowerCase(); const first=v.split(' ')[0]; const others=nodes.filter(p=>p!==except);
  return others.find(p=>p.name.toLowerCase()===v) || others.find(p=>p.name.toLowerCase().startsWith(v+' ')) || (others.filter(p=>p.name.toLowerCase().split(' ')[0]===first).length===1 ? others.find(p=>p.name.toLowerCase().split(' ')[0]===first)! : null);
}
export function personRecord(n: Person): PersonRecord { const r={ tags:n.tags, ring:n.ring||1 } as PersonRecord; PF.forEach(k=>{ r[k]=n[k]||''; }); return r; }
/** What the recogniser should expect to hear: the people, companies and places already on the map, nearest first. */
export function listenTerms(): string[] { const out: string[]=[], seen=new Set<string>(); const add=(v?: string)=>{ v=(v||'').trim(); if (v && !seen.has(v.toLowerCase())){ seen.add(v.toLowerCase()); out.push(v); } };
  nodes.filter(n=>n.degree===1).forEach(n=>add(n.name)); nodes.filter(n=>n.degree===2).forEach(n=>add(n.name));
  nodes.forEach(n=>{ add(n.company); add(n.where); }); nodes.forEach(n=>{ add(n.school); add(n.city); }); return out.slice(0,100); }
