// Your own map, kept in Supabase. Signed in, the page shows your people instead of the sample and writes every
// change through, in order. Agents write to the same tables through the MCP server; what they change arrives here live.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { CFG, CLOUD } from '@/config';
import { toNode, toRow, type Database } from '@/data/rows';
import { store } from '@/data/store';
import { placeGeo } from '@/graph/geo';
import { R } from '@/lib/random';
import type { NoteDoc, Person } from '@/types';
import { YOU, bfs, byId, links, nodes, tie } from '@/model';
import { view } from '@/state';
import { cloudSheet } from '@/ui/account';
import { panel, say } from '@/ui/dom';
import { graphChanged, updateStats } from '@/ui/edit';
import { renderPanel } from '@/ui/panel';
import { select } from '@/ui/select';

const client: SupabaseClient<Database> | null = CFG ? createClient<Database>(CFG.url, CFG.anonKey, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true } }) : null;
let user: User | null=null, pending=false, quietUntil=0;
/** Counts our own writes. A reload that started before a write must not overwrite what the write changed. */
let writes=0;
/** Display names of the agents that have written to this map, by client id. */
const names: Record<string, string>={};
const forgetSession=()=>{ try{ Object.keys(localStorage).filter(k=>/^sb-.*-auth-token$/.test(k)).forEach(k=>localStorage.removeItem(k)); }catch(e){} };

// Writes run one after another, so a person always lands before their ties. A duplicate is not an error.
type Result = { error: { code?: string } | null };
let chain: Promise<void>=Promise.resolve();
function run(what: string, fn: (db: SupabaseClient<Database>) => PromiseLike<Result>){
  quietUntil=Date.now()+1500; writes++;
  chain=chain.then(()=>fn(client!)).then(res=>{ if (res&&res.error&&res.error.code!=='23505') throw res.error; }).catch(e=>{ console.warn('cloud:',what,e); say(`Could not save ${what}. It will not be on your other devices.`); });
  return chain;
}

/** Bring the map in line with the database, keeping everyone already on screen where they are. */
async function load(){
  const db=client!; const asOf=writes;
  const [pr,pe,ti,no,np,ac]=await Promise.all([
    db.from('profiles').select('*').eq('id',user!.id).maybeSingle(),
    db.from('people').select('*').order('created_at'),
    db.from('ties').select('a_id,b_id'),
    db.from('notes').select('id,kind,body,created_at,created_by').order('created_at',{ascending:false}),
    db.from('note_people').select('note_id,person_id'),
    db.from('activity').select('actor').neq('actor','you').order('at',{ascending:false}).limit(200) ]);
  const err=pr.error||pe.error||ti.error||no.error||np.error; if (err) throw err;
  // We wrote, or a form opened, while this was in flight: what came back may predate it. Try again when things are quiet.
  if (asOf!==writes||view.editing||view.dictate||view.writing){ pending=true; return; }
  for (const a of new Set((ac.data||[]).map(x=>x.actor))) if (!names[a]){ const r=await db.rpc('actor_name',{ cid:a }); names[a]=typeof r.data==='string'?r.data:a; }
  if (pr.data){ const p=pr.data; YOU.name=p.name||'You'; YOU.title=p.title||''; YOU.company=p.company||''; YOU.school=p.school||''; YOU.city=p.city||''; YOU.tags=p.tags||[]; }
  const prev=new Map(nodes.map(n=>[n.id,n])); const now=performance.now();
  nodes.length=0; nodes.push(YOU); links.length=0;
  (pe.data||[]).forEach(r=>{ const fresh=toNode(r); const old=prev.get(fresh.id); let n: Person;
    if (old) n=Object.assign(old,fresh);   // the same object with new facts, so a page or form holding this person stays valid
    else { n=fresh; n.x=(YOU.x||view.W/2)+(R()-.5)*160; n.y=(YOU.y||view.H/2)+(R()-.5)*160; n.born=now; n.life=0; n.hs=1; placeGeo(n); }
    nodes.push(n); });
  const ids=new Set(nodes.map(n=>n.id));
  (ti.data||[]).forEach(t=>{ const a=t.a_id||'you', b=t.b_id; if (ids.has(a)&&ids.has(b)) links.push(tie(a,b)); });
  const about=new Map<string, string[]>(); (np.data||[]).forEach(l=>{ if (ids.has(l.person_id)) about.set(l.note_id,[...(about.get(l.note_id)||[]),l.person_id]); });
  store.notebook=(no.data||[]).map(x=>({ id:x.id, body:x.body, kind:x.kind, at:x.created_at, people:about.get(x.id)||[], by:x.created_by }));
  graphChanged();
  if (view.selected){ const s=byId.get(view.selected.id); if (s){ view.selected=s; if (!panel.hidden&&!view.editing) renderPanel(s, bfs(YOU,s)||[s]); } else select(null); }
  pending=false;
}
// Something changed in the database. Reload soon, but not in the middle of our own writes or while a form is open.
let timer: ReturnType<typeof setTimeout> | undefined;
const busy=()=>Date.now()<quietUntil||!!view.editing||!!view.dictate||view.writing;
function kick(){ if (busy()){ pending=true; return; } clearTimeout(timer); timer=setTimeout(()=>{ if (busy()){ pending=true; return; } load().catch(e=>console.warn('cloud: reload',e)); },400); }

export const cloud = {
  /** True once signed in. Until then every write below does nothing and the page keeps its edits locally. */
  on: false,
  get user(){ return user; },
  savePerson(n: Person){ if (cloud.on&&n!==YOU) run(n.name||'a person',db=>db.from('people').upsert(toRow(n))); },
  saveProfile(){ if (cloud.on) run('your details',db=>db.from('profiles').upsert({ id:user!.id, name:YOU.name==='You'?'':YOU.name, title:YOU.title||'', company:YOU.company||'', school:YOU.school||'', city:YOU.city||'', tags:YOU.tags||[] })); },
  removePerson(id: string){ if (cloud.on) run('the removal',db=>db.from('people').delete().eq('id',id)); },
  /** Record or remove a tie. "you" is stored as an empty first end, and pairs are stored in a fixed order. */
  tie(a: string, b: string, added: boolean){ if (!cloud.on) return; let x=a==='you'?null:a, y=b==='you'?null:b; if (y===null){ y=x; x=null; } if (y===null) return; if (x!==null&&x>y){ const t=x; x=y; y=t; }
    const A=x, B=y;
    run('a connection',db=>{ if (added) return db.from('ties').insert({ a_id:A, b_id:B }); const d=db.from('ties').delete().eq('b_id',B); return A===null ? d.is('a_id',null) : d.eq('a_id',A); }); },
  /** A note and its links to people. The note is written first, since a link cannot point at a note that is not there yet. */
  addNote(note: NoteDoc){ if (!cloud.on) return; const links=note.people.map(p=>({ note_id:note.id, person_id:p }));
    run('the note',db=>db.from('notes').insert({ id:note.id, kind:note.kind, body:note.body })); if (links.length) run('who the note is about',db=>db.from('note_people').insert(links)); },
  updateNote(note: NoteDoc, relink: boolean){ if (!cloud.on) return; const links=note.people.map(p=>({ note_id:note.id, person_id:p }));
    run('the note',db=>db.from('notes').update({ kind:note.kind, body:note.body }).eq('id',note.id));
    if (relink){ run('who the note is about',db=>db.from('note_people').delete().eq('note_id',note.id)); if (links.length) run('who the note is about',db=>db.from('note_people').insert(links)); } },
  deleteNote(id: string){ if (cloud.on) run('the note',db=>db.from('notes').delete().eq('id',id)); },
  sendCode: (email: string)=>client!.auth.signInWithOtp({ email, options:{ shouldCreateUser:true, emailRedirectTo:/^https?:$/.test(location.protocol)?location.origin+location.pathname:undefined } }),
  verify: (email: string, token: string)=>client!.auth.verifyOtp({ email, token, type:'email' }),
  async signOut(){ await client!.auth.signOut(); forgetSession(); },
  /** Who wrote something, for display. */
  actorName: (id: string)=>client ? (names[id]||'an agent') : id,
  flush(){ if (pending&&cloud.on) kick(); },
  async start(){
    if (!client) return;
    const btn=document.getElementById('cloudBtn'); if (btn){ btn.hidden=false; btn.addEventListener('click',cloudSheet); }
    const { data:{ session } }=await client.auth.getSession().catch(()=>({data:{session:null}}));
    if (!session){ if (CLOUD){ forgetSession(); location.reload(); } return; }
    // Arrived by the link in a sign-in mail: the page was drawn as the sample before the session existed, so draw it again.
    if (!CLOUD){ history.replaceState(null,'',location.pathname); location.reload(); return; }
    user=session.user; cloud.on=true; if (btn) btn.textContent='Account';
    try{ await load(); }catch(e){ console.warn('cloud: load',e); say('Could not load your map. Check your connection.'); }
    updateStats();
    client.channel('intesa-live').on('postgres_changes',{ event:'*', schema:'public' },kick).subscribe();
    setInterval(cloud.flush,2000);
  },
};
