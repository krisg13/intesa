// A person's page: how you know them, the path to them, what you share, what you remember.
import { cloud } from '@/data/cloud';
import { addNote, notesFor, removeNote } from '@/data/notes';
import { todosFor } from '@/data/todos';
import { whenLabel } from '@/lib/notes';
import { socialUrl } from '@/lib/vcard';
import { KINDS, YOU, byId, linkBetween, nodes, shared, suggestionsFor } from '@/model';
import { view } from '@/state';
import type { Field, Person, Shared } from '@/types';
import { esc, field, panelBody } from '@/ui/dom';
import { renderEdit, startEdit } from '@/ui/edit';
import { showNotes } from '@/ui/modes';
import { openNote, startNote } from '@/ui/notes';
import { showSave } from '@/ui/save';
import { setSug } from '@/ui/select';
import { todoRows, wireTodos } from '@/ui/todos';
import { startVoice } from '@/voice/voice';

export const why = (s: Shared[]) => s.map(x=>x.k==='company'?'both at '+x.v:x.k==='school'?'both went to '+x.v:x.k==='city'?'both in '+x.v:'both into '+x.v).join(', ');
let snN=0;
/** A sidenote: provenance in the margin on a wide screen, behind a numeral on a phone. */
function sn(t: string){ snN++; return `<label for="sn-${snN}" class="margin-toggle sidenote-number"></label><input type="checkbox" id="sn-${snN}" class="margin-toggle"><span class="sidenote">${t}</span>`; }
function lead(n: Person){
  const first = n.name.split(' ')[0]||n.name; const v=n.via, who=v&&byId.get(v.id); const c=[0,0,0,0]; nodes.forEach(m=>c[m.degree]++);
  const pl = (k: number, w: string) => `${k} ${w}${k>1?'s':''}`;
  if (n.degree===0) return `<p><span class="newthought">The centre of the map.</span> ${c[1]} people you know first-hand, ${c[2]} seen beside them in your mail and calendar, and ${c[3]} who exist only as names. ${sn('Nothing here comes from other users. Intesa reads your own contacts, mail, calendar and notes.')}</p>`;
  if (n.degree===1){
    const firstSeen = who ? (v.how==='cc'?`first cc’d with ${esc(who.name)}`:v.how==='invite'?`first on a calendar invite with ${esc(who.name)}`:v.how==='group'?`first in a group text with ${esc(who.name)}`:v.how==='note'?`first in your note on ${esc(who.name)}`:v.how==='intro'?`introduced by ${esc(who.name)}`:`first mentioned by ${esc(who.name)}`) : '';
    const mail = n.emailCount ? `${n.emailCount} ${n.emailCount===1?'email':'emails'} since${n.lastContact?`, most recently ${esc(n.lastContact)}`:''}.` : '';
    if (n.where) return `<p><span class="newthought">You met at ${esc(n.where)}</span>${n.when?`, ${esc(n.when)}`:''}.${sn(`Direct. ${mail||'Added by you.'}${firstSeen?' '+firstSeen[0].toUpperCase()+firstSeen.slice(1)+'.':''}`)} ${esc(first)} is one of ${c[1]} people you know first-hand.</p>`;
    if (n.emailCount) return `<p><span class="newthought">You know ${esc(first)} first-hand.</span> ${n.sources.includes('Gmail')?`You have written to them ${n.emailCount===1?'once':n.emailCount+' times'}${n.lastContact?`, most recently ${esc(n.lastContact)}`:''}.`:mail}${sn(`Direct. ${firstSeen?firstSeen[0].toUpperCase()+firstSeen.slice(1)+'.':'One of '+c[1]+' people in the first ring.'}`)}</p>`;
    const src=(s: string)=>n.sources.includes(s);
    const from = src('Phone contacts')||src('Contact cards') ? `${first} is in your contacts.` : src('LinkedIn') ? `You are connected to ${first} on LinkedIn.` : src('Imported file') ? `${first} came in from a file.` : '';
    if (from) return `<p><span class="newthought">${esc(from)}</span> ${firstSeen?`Intesa had seen them before that, ${firstSeen}.`:'Nothing in your mail or calendar yet.'}${sn('Direct. Everyone you bring in starts in the first ring.')}</p>`;
    return `<p><span class="newthought">You added ${esc(first)} yourself.</span> ${firstSeen?`Intesa had seen them before that, ${firstSeen}.`:'Nothing in your mail or calendar yet.'}${sn('Direct. Counted in the first ring because you said so.')}</p>`;
  }
  if (n.degree===2){
    if (!who) return `<p><span class="newthought">You have never written to ${esc(first)}.</span> You placed them in the second ring yourself.${sn('Seen. Present around people you know, never addressed directly.')}</p>`;
    const how = v.how==='cc' ? `cc’d on ${pl(v.n!,'thread')}, most recently ${esc(v.last)}` : v.how==='invite' ? `on ${pl(v.n!,'calendar invite')}, the last ${esc(v.last)}` : `in a group text, last active ${esc(v.last)}`;
    return `<p><span class="newthought">You have never written to ${esc(first)}.</span> They turned up alongside ${esc(who.name)}, ${how}.${sn(`Seen, by way of ${esc(n.sources.join(' and '))}. One of ${c[2]} people in the second ring.`)}</p>`;
  }
  if (!who) return `<p><span class="newthought">${esc(first)} exists here only as a name.</span> You added them without any contact of your own.${sn('Mentioned. The third ring.')}</p>`;
  const how = v.how==='note' ? `Your note on ${esc(who.name)} says “${esc(v.q)}”.` : v.how==='intro' ? `${esc(who.name)} offered to introduce you, ${esc(v.last)}; it has not happened yet.` : `${esc(who.name)} calls them “${esc(v.q)}”.`;
  return `<p><span class="newthought">${esc(first)} exists here only as context.</span> ${how}${sn(`Mentioned. No contact of your own; one of ${c[3]} names in the third ring.`)}</p>`;
}
export function renderPanel(n: Person, path: Person[]){
  if (view.editing===n) return renderEdit(n);
  const sharedYou = shared(YOU,n);
  const connectors = path.length>2 ? path.slice(1,-1) : [];
  const hopItems = path.map((p,i)=>{ const next=path[i+1]; const l=next?linkBetween(p,next):null; const toPlace = next===n && n.where;
    return `<li><span class="who">${esc(p.name)}</span>${toPlace?`<span class="why"><b>${esc(p.degree===0?'met there':'introduced you there')}</b></span>`:l?`<span class="why"><b>${esc(l.reason.toLowerCase())}</b>${p.degree===0&&next.emailCount?`; ${next.emailCount} emails, last ${esc(next.lastContact)}`:''}</span>`:''}</li>`; });
  if (n.where && n.degree) hopItems.splice(hopItems.length-1,0,`<li class="place"><span class="who">${esc(n.where)}</span><span class="why"><b>${esc(n.when||'a place')}</b></span></li>`);
  const hops = hopItems.join('');
  const first = n.name.split(' ')[0]||n.name;
  // Notes about this person: your own, which open on the Notes page, then what the sample mail says.
  type Row = { k: string; t: string; d?: string; src?: string; by?: string; sample?: boolean; id?: string; also?: string };
  const mine: Row[] = notesFor(n.id).map(x=>({ k:x.kind, t:x.body, d:whenLabel(x.at), by:x.by, id:x.id, also:x.people.filter(p=>p!==n.id).map(p=>byId.get(p)).filter(p=>!!p).map(p=>p!.name).join(', ') }));
  const samples: Row[] = (n.threads||[]).map(t=>({k:'Conversation',src:t.ch,d:t.date,t:`${t.subject}. ${t.snippet}`,sample:true}));
  const notesHtml = [...mine,...samples].map(x=>`<div class="tn"><span class="k">${esc(x.k)}${x.src?`, <b>${esc(x.src)}</b>`:''}${x.by&&x.by!=='you'?`, <b>by ${esc(cloud.actorName(x.by))}</b>`:''}</span><p>${x.id?`<button type="button" data-note="${esc(x.id)}">${esc(x.t)}</button>`:esc(x.t)}${x.also?` <i>with ${esc(x.also)}</i>`:''}</p><span class="when">${esc(x.d||'')}</span>${x.sample?'<span></span>':`<button type="button" class="x" data-del="${esc(x.id!)}" aria-label="Delete note">×</button>`}</div>`).join('');
  const tissueHtml = `${notesHtml?`<div class="tissue">${notesHtml}</div>`:`<p class="note">Nothing yet. Family, background, what you last talked about: anything that helps you remember ${esc(first)}.</p>`}
    <form class="addnote"><select name="k" aria-label="Kind">${KINDS.map(k=>`<option>${k}</option>`).join('')}</select><input name="t" placeholder="add something about ${esc(first)}" autocomplete="off"></form>
    <div class="acts"><button type="button" class="act" id="noteAbout">Write a longer note</button></div>`;
  const soc = ([['linkedin','LinkedIn','https://www.linkedin.com/in/'],['facebook','Facebook','https://www.facebook.com/'],['instagram','Instagram','https://www.instagram.com/'],['xhandle','X','https://x.com/']] as [Field, string, string][]).filter(([k])=>n[k]).map(([k,label,base])=>`<a href="${esc(socialUrl(n[k],base))}" target="_blank" rel="noopener">${label}</a>`).join('');
  const reach = [n.workEmail?`<div><span>Work</span><a href="mailto:${esc(n.workEmail)}">${esc(n.workEmail)}</a></div>`:'', n.personalEmail?`<div><span>Personal</span><a href="mailto:${esc(n.personalEmail)}">${esc(n.personalEmail)}</a></div>`:'', n.phone?`<div><span>Phone</span><a href="tel:${esc(n.phone.replace(/[^+\d]/g,''))}">${esc(n.phone)}</a></div>`:''].join('');
  const intros = connectors.length ? connectors.map((c,i)=>{ const next=path[i+2]; const l=linkBetween(c,next); const to = next===n ? '' : ` to ${esc(next.name)}`;
    return `<div class="row"><span>Ask ${esc(c.name)} for an intro${to}.</span><span class="m">${esc(l?l.reason:'')}${c.emailCount?`; you and ${esc(c.name.split(' ')[0])}: ${c.emailCount} emails${c.emailCount>25?', <b>warm</b>':''}`:''}</span></div>`; }).join('') : '';
  const tissue = suggestionsFor(n), todos = n.degree ? todosFor(n.id) : [];
  const groundItems = (n.degree ? [n.company,n.school,n.city,n.where,...n.tags] : [n.school,n.city,...n.tags]).filter(Boolean);
  const ground = groundItems.map(v=> `<button class="w${sharedYou.some(s=>s.v===v)?' hit':''}" data-q="${esc(v)}">${esc(v)}</button>`).join(', ');
  const sub = n.degree===0 ? 'Where every path begins.' : esc([[n.title,n.company].filter(Boolean).join(' at '), n.city].filter(Boolean).join(', ')||'No details yet.');
  panelBody.innerHTML = `
    <h2>${esc(n.name)}</h2>
    <div class="sub">${sub}</div>
    ${soc?`<div class="links">${soc}</div>`:''}
    <div class="acts top"><button type="button" class="act" id="editBtn">${n.degree?'Edit':'Edit profile'}</button>${n.degree&&cloud.on?`<button type="button" class="act" id="sayBtn">Speak</button>`:''}${n.degree?`<button type="button" class="act" id="vcfBtn">Save to phone</button>`:''}</div>
    <section>${lead(n)}</section>
    ${n.degree&&(path.length>2||n.where)?`<section><h3>How you're connected</h3><ol class="seq">${hops}</ol></section>`:''}
    ${intros?`<section><h3>Best path in</h3>${intros}</section>`:''}
    <section><h3>${n.degree?'Common ground':'Your profile'}</h3><p class="ground">${ground}.</p>${n.degree&&sharedYou.length?`<p class="note" style="margin-top:.4rem">Underlined is what you share. Click any word to find everyone who shares it.</p>`:''}</section>
    ${todos.length?`<section><h3>To do</h3><div class="tissue">${todoRows(todos)}</div></section>`:''}
    ${n.degree?`<section><h3>Notes</h3>${tissueHtml}</section>`:''}
    ${reach?`<section><h3>Reach</h3><div class="reach">${reach}</div></section>`:''}
    ${tissue.length?`<section><h3>Suggested introductions</h3>${tissue.map(({m,s},i)=>`<button class="sug" data-a="${n.id}" data-b="${m.id}"><span class="idx">${i+1}</span><span class="n">${esc(m.name)}</span><span class="why">${why(s)}</span></button>`).join('')}</section>`:''}
    ${n.degree?`<section><p class="note">Sources: ${n.sources.map(esc).join(', ')}.</p></section>`:''}`;
  panelBody.querySelector('#editBtn')!.addEventListener('click',()=>startEdit(n));
  wireTodos(panelBody,()=>renderPanel(n,path));
  panelBody.querySelector('#sayBtn')?.addEventListener('click',startVoice);
  const vb=panelBody.querySelector('#vcfBtn'); if (vb) vb.addEventListener('click',()=>showSave(n));
  const nf=panelBody.querySelector<HTMLFormElement>('.addnote'); if (nf){
    nf.addEventListener('submit',ev=>{ ev.preventDefault(); const t=field(nf,'t').value.trim(); if (!t) return; const k=field(nf,'k').value; addNote({ body:t, kind:k, people:[n.id] }); renderPanel(n,path); const f2=panelBody.querySelector<HTMLFormElement>('.addnote')!; field(f2,'k').value=k; field(f2,'t').focus(); });
    panelBody.querySelectorAll<HTMLElement>('[data-del]').forEach(b=>b.addEventListener('click',()=>{ removeNote(b.dataset.del!); renderPanel(n,path); }));
    panelBody.querySelectorAll<HTMLElement>('[data-note]').forEach(b=>b.addEventListener('click',()=>{ showNotes(true); openNote(b.dataset.note!); }));
    panelBody.querySelector('#noteAbout')!.addEventListener('click',()=>{ showNotes(true); startNote({ people:[n.id] }); });
  }
  panelBody.querySelectorAll<HTMLElement>('.sug').forEach(b=>{ const pair={a:byId.get(b.dataset.a!)!,b:byId.get(b.dataset.b!)!}; b.addEventListener('mouseenter',()=>setSug(pair,false)); b.addEventListener('mouseleave',()=>{ if(!b.classList.contains('on')) setSug(null,false); }); b.addEventListener('click',()=>{ const on=b.classList.toggle('on'); panelBody.querySelectorAll('.sug.on').forEach(e=>{ if(e!==b) e.classList.remove('on'); }); setSug(on?pair:null,false); }); });
}
