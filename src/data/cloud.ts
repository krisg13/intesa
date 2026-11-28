// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { CFG, CLOUD } from '@/config';
import { store } from '@/data/store';
import { placeGeo } from '@/graph/geo';
import { R } from '@/lib/random';
import { YOU, bfs, byId, links, nodes } from '@/model';
import { view } from '@/state';
import { cloudSheet } from '@/ui/account';
import { panel, say } from '@/ui/dom';
import { graphChanged, updateStats } from '@/ui/edit';
import { renderPanel } from '@/ui/panel';
import { select } from '@/ui/select';

// ───────────────────────── your own map, kept in Supabase ─────────────────────────
// Signed in, the page shows your people instead of the sample and writes every change through, in order.
// Agents write to the same tables through the MCP server; what they change arrives here live.
export const cloud = (()=>{
  const o={ on:false, user:null, client:null, pending:false, quietUntil:0, names:{} };
  const noop=()=>{};
  if (!CFG) return Object.assign(o,{ start:noop, savePerson:noop, saveProfile:noop, removePerson:noop, tie:noop, addNote:()=>null, deleteNote:noop, flush:noop, actorName:x=>x });
  o.client=createClient(CFG.url, CFG.anonKey, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:false } });
  const P2R={ title:'title',company:'company',school:'school',city:'city',workEmail:'work_email',personalEmail:'personal_email',phone:'phone',linkedin:'linkedin',facebook:'facebook',instagram:'instagram',xhandle:'x_handle',where:'met_where',when:'met_when' };
  const toRow=n=>{ const r={ id:n.id, name:n.name||'Someone', tags:n.tags||[], ring:n.ring||1, sources:n.sources||[] }; for (const k in P2R) r[P2R[k]]=n[k]||''; return r; };
  const toNode=r=>{ const n={ id:r.id, name:r.name, tags:r.tags||[], ring:r.ring||1, degree:r.ring||1, sources:r.sources||[], anchors:[], by:r.created_by }; for (const k in P2R) n[k]=r[P2R[k]]||''; return n; };
  const dstr=iso=>new Date(iso).toLocaleDateString('en',{month:'short',day:'numeric'});
  // writes run one after another, so a person always lands before their ties
  let chain=Promise.resolve();
  const run=(what,fn)=>{ o.quietUntil=Date.now()+1500; chain=chain.then(fn).then(res=>{ if (res&&res.error&&res.error.code!=='23505') throw res.error; }).catch(e=>{ console.warn('cloud:',what,e); say(`Could not save ${what}. It will not be on your other devices.`); }); return chain; };
  o.savePerson=n=>{ if (o.on&&n!==YOU) run(n.name||'a person',()=>o.client.from('people').upsert(toRow(n))); };
  o.saveProfile=()=>{ if (o.on) run('your details',()=>o.client.from('profiles').upsert({ id:o.user.id, name:YOU.name==='You'?'':YOU.name, title:YOU.title||'', company:YOU.company||'', school:YOU.school||'', city:YOU.city||'', tags:YOU.tags||[] })); };
  o.removePerson=id=>{ if (o.on) run('the removal',()=>o.client.from('people').delete().eq('id',id)); };
  o.tie=(a,b,added)=>{ if (!o.on) return; let x=a==='you'?null:a, y=b==='you'?null:b; if (y===null){ y=x; x=null; } if (y===null) return; if (x!==null&&x>y){ const t=x; x=y; y=t; }
    run('a connection',()=>{ if (added) return o.client.from('ties').insert({ a_id:x, b_id:y }); let d=o.client.from('ties').delete().eq('b_id',y); return x===null ? d.is('a_id',null) : d.eq('a_id',x); }); };
  o.addNote=(personId,k,t)=>{ if (!o.on) return null; const id=crypto.randomUUID(); run('the note',()=>o.client.from('notes').insert({ id, person_id:personId, kind:k, body:t })); return id; };
  o.deleteNote=id=>{ if (o.on) run('the note',()=>o.client.from('notes').delete().eq('id',id)); };
  o.sendCode=email=>o.client.auth.signInWithOtp({ email, options:{ shouldCreateUser:true } });
  o.verify=(email,token)=>o.client.auth.verifyOtp({ email, token, type:'email' });
  o.signOut=()=>o.client.auth.signOut();
  o.actorName=id=>o.names[id]||'an agent';
  async function load(){
    const [pr,pe,ti,no,ac]=await Promise.all([
      o.client.from('profiles').select('*').eq('id',o.user.id).maybeSingle(),
      o.client.from('people').select('*').order('created_at'),
      o.client.from('ties').select('a_id,b_id'),
      o.client.from('notes').select('id,person_id,kind,body,created_at,created_by').order('created_at',{ascending:false}),
      o.client.from('activity').select('actor').neq('actor','you').order('at',{ascending:false}).limit(200) ]);
    const err=pr.error||pe.error||ti.error||no.error; if (err) throw err;
    for (const a of new Set((ac.data||[]).map(x=>x.actor))) if (!o.names[a]){ const r=await o.client.rpc('actor_name',{ cid:a }); o.names[a]=typeof r.data==='string'?r.data:a; }
    if (pr.data){ const p=pr.data; YOU.name=p.name||'You'; YOU.title=p.title||''; YOU.company=p.company||''; YOU.school=p.school||''; YOU.city=p.city||''; YOU.tags=p.tags||[]; }
    const prev=new Map(nodes.map(n=>[n.id,n])); const now=performance.now();
    nodes.length=0; nodes.push(YOU); links.length=0;
    (pe.data||[]).forEach(r=>{ const n=toNode(r); const old=prev.get(n.id);
      if (old){ ['x','y','vx','vy','born','life','hs','gx','gy'].forEach(k=>{ n[k]=old[k]; }); }
      else { n.x=(YOU.x||view.W/2)+(R()-.5)*160; n.y=(YOU.y||view.H/2)+(R()-.5)*160; n.born=now; n.life=0; n.hs=1; placeGeo(n); }
      nodes.push(n); });
    const ids=new Set(nodes.map(n=>n.id));
    (ti.data||[]).forEach(t=>{ const a=t.a_id||'you', b=t.b_id; if (ids.has(a)&&ids.has(b)) links.push({source:a,target:b}); });
    store.notes={}; (no.data||[]).forEach(x=>{ if (!x.person_id) return; (store.notes[x.person_id]=store.notes[x.person_id]||[]).push({ id:x.id, k:x.kind, t:x.body, d:dstr(x.created_at), by:x.created_by }); });
    graphChanged();
    if (view.selected){ const s=byId.get(view.selected.id); if (s){ view.selected=s; if (!panel.hidden&&!view.editing) renderPanel(s, bfs(YOU,s)||[s]); } else select(null); }
    o.pending=false;
  }
  let timer=null;
  const kick=()=>{ if (Date.now()<o.quietUntil||view.editing||view.dictate){ o.pending=true; return; } clearTimeout(timer); timer=setTimeout(()=>load().catch(e=>console.warn('cloud: reload',e)),400); };
  o.flush=()=>{ if (o.pending&&o.on) kick(); };
  o.start=async()=>{
    const btn=document.getElementById('cloudBtn'); if (btn){ btn.hidden=false; btn.addEventListener('click',cloudSheet); }
    const { data:{ session } }=await o.client.auth.getSession().catch(()=>({data:{session:null}}));
    if (!session){ if (CLOUD){ try{ Object.keys(localStorage).filter(k=>/^sb-.*-auth-token$/.test(k)).forEach(k=>localStorage.removeItem(k)); }catch(e){} location.reload(); } return; }
    o.user=session.user; o.on=true; if (btn) btn.textContent='Account';
    try{ await load(); }catch(e){ console.warn('cloud: load',e); say('Could not load your map. Check your connection.'); }
    updateStats();
    o.client.channel('intesa-live').on('postgres_changes',{ event:'*', schema:'public' },kick).subscribe();
    setInterval(o.flush,2000);
  };
  return o;
})();
