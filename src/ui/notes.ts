// The Notes page: a list of what you have written, newest first, and a plain page to write on.
// Save keeps a note and goes back to the list; leaving any other way keeps it too. Its first line is its title.
// You can type or speak. Typing @ and a few letters of a name links that person to the note.
import { addNote, allNotes, noteById, removeNote, updateNote } from '@/data/notes';
import { openTodos } from '@/data/todos';
import { atMatches, atToken, mentioned, noteSnippet, noteTitle, whenLabel } from '@/lib/notes';
import { YOU, byId, nodes } from '@/model';
import { canListen } from '@/native';
import { view } from '@/state';
import { cloud } from '@/data/cloud';
import { esc, notesBody, notesPanel, page } from '@/ui/dom';
import { select } from '@/ui/select';
import { todoRows, wireTodos } from '@/ui/todos';
import { startHearing, stopHearing, type Hearing } from '@/voice/listen';

/** The note on the page. `id` is null until it has been saved once. */
let open: { id: string | null; body: string; people: string[]; dirty: boolean } | null = null;
let listening = false;

const names = (ids: string[]) => ids.map(id=>byId.get(id)).filter(p=>!!p).map(p=>p!.name);

export function renderNotes(){ if (open) renderPad(); else renderNoteList(); }
/** The map or the notes changed underneath: redraw the list if it is showing. A note being written is left alone. */
export function refreshNotes(){ if (!notesPanel.hidden && !open) renderNoteList(); }

function renderNoteList(){
  const list = allNotes(), todo = openTodos();
  const rows = list.map(n=>{ const who=names(n.people), rest=noteSnippet(n.body);
    return `<button type="button" class="nt" data-id="${esc(n.id)}"><span class="n">${esc(noteTitle(n.body))}</span><span class="when">${esc(whenLabel(n.at))}</span>${rest?`<span class="m">${esc(rest)}</span>`:''}${who.length?`<span class="who">${esc(who.join(', '))}</span>`:''}</button>`; }).join('');
  notesBody.innerHTML = `<h2>Notes</h2>
    <p class="lede">${list.length ? `${list.length} ${list.length===1?'note':'notes'}, newest first.` : 'Nothing yet. Write down a conversation while it is fresh, or say it.'}</p>
    <div class="acts top"><button type="button" class="act" id="noteNew">New note</button>${canListen?`<button type="button" class="act" id="noteSay">Speak a note</button>`:''}</div>
    ${todo.length?`<section class="todo"><h3>To do</h3><div class="tissue">${todoRows(todo,true)}</div></section>`:''}
    <div class="nlist">${rows}</div>`;
  wireTodos(notesBody,renderNoteList);
  notesBody.querySelector('#noteNew')!.addEventListener('click',()=>startNote());
  const say=notesBody.querySelector('#noteSay'); if (say) say.addEventListener('click',()=>startNote({ speak:true }));
  notesBody.querySelectorAll<HTMLElement>('.nt').forEach(b=>b.addEventListener('click',()=>openNote(b.dataset.id!)));
}

/** Start a blank note, optionally about someone, optionally listening straight away. */
export function startNote(o: { people?: string[]; speak?: boolean } = {}){
  put(); open={ id:null, body:'', people:(o.people||[]).filter(p=>p!=='you'), dirty:false }; view.writing=true;
  renderPad(); page.scrollTop=0;
  if (o.speak && canListen) dictate(); else pad()?.focus();
}
export function openNote(id: string){
  const n=noteById(id); if (!n) return;
  put(); open={ id:n.id, body:n.body, people:[...n.people], dirty:false }; view.writing=true;
  renderPad(); page.scrollTop=0;
}
/** Save what is on the page, if it changed. A note with no words is not kept. */
function put(){
  const o=open; if (!o||!o.dirty) return; const body=o.body.trim();
  if (!body){ if (o.id){ removeNote(o.id); o.id=null; } }
  else if (o.id) updateNote(o.id,{ body, people:o.people });
  else o.id=addNote({ body, people:o.people }).id;
  o.dirty=false;
}
/** Leave the note that is open, saving it, and go back to the list. */
export function closeNote(){ if (listening){ stopHearing(); listening=false; } put(); open=null; view.writing=false; }

const pad = () => notesBody.querySelector<HTMLTextAreaElement>('textarea');
const grow = (t: HTMLTextAreaElement) => { t.style.height='auto'; t.style.height=(t.scrollHeight+2)+'px'; };
function setStatus(text: string, live=false){ const s=notesBody.querySelector('#noteStatus'); if (!s) return; s.textContent=text; s.classList.toggle('live',live); const b=notesBody.querySelector('#noteListen'); if (b) b.textContent=live?'Stop listening':'Speak'; }
function byline(){ const o=open!; const n=o.id?noteById(o.id):null; if (!n) return 'New note';
  return whenLabel(n.at)+(n.by&&n.by!=='you'?`, written by ${cloud.actorName(n.by)}`:''); }

function renderPad(){
  const o=open!; const linked=o.people.map(id=>byId.get(id)).filter(p=>!!p).map(p=>p!);
  notesBody.innerHTML = `<form class="edit notepad" autocomplete="off">
    <div class="acts top"><button type="button" class="act save" id="noteBack">Save</button>${canListen?`<button type="button" class="act" id="noteListen">Speak</button>`:''}${o.id?`<button type="button" class="act rm" id="noteDel">Delete</button>`:''}</div>
    <p class="note status" id="noteStatus">${esc(byline())}</p>
    <textarea name="body" rows="5" placeholder="What did you talk about? Type @ to link someone." aria-label="Note">${esc(o.body)}</textarea>
    <p class="note hints at" id="noteAt" hidden></p>
    <section><h3>People</h3>
      ${linked.map(p=>`<div class="conn"><button type="button" class="who" data-open="${esc(p.id)}">${esc(p.name)}</button><button type="button" class="x" data-unlink="${esc(p.id)}" aria-label="Unlink ${esc(p.name)}">×</button></div>`).join('')||`<p class="note">Nobody linked yet. Type @ and a name in the note.</p>`}
      <p class="note hints" id="noteHints" hidden></p>
    </section>
  </form>`;
  const f=notesBody.querySelector<HTMLFormElement>('form')!, t=pad()!; grow(t); hints();
  f.addEventListener('submit',ev=>ev.preventDefault());
  t.addEventListener('input',()=>{ o.body=t.value; o.dirty=true; grow(t); hints(); at(); });
  t.addEventListener('keyup',ev=>{ if (/^Arrow|^Home$|^End$/.test(ev.key)) at(); }); t.addEventListener('click',at);
  // return or tab takes the first name offered, so a name can be linked without leaving the keyboard
  t.addEventListener('keydown',ev=>{ if (ev.key!=='Enter' && ev.key!=='Tab') return; const b=notesBody.querySelector<HTMLElement>('#noteAt:not([hidden]) [data-at]'); if (b){ ev.preventDefault(); b.click(); } });
  f.querySelector('#noteBack')!.addEventListener('click',()=>{ closeNote(); renderNoteList(); page.scrollTop=0; });
  const del=f.querySelector('#noteDel'); if (del) del.addEventListener('click',()=>{ if (!del.classList.contains('armed')){ del.classList.add('armed'); del.textContent='Tap again to delete'; return; }
    if (listening){ stopHearing(); listening=false; } if (o.id) removeNote(o.id); open=null; view.writing=false; renderNoteList(); page.scrollTop=0; });
  const sp=f.querySelector('#noteListen'); if (sp) sp.addEventListener('click',()=>{ if (listening){ stopHearing(); listening=false; setStatus(byline()); } else dictate(); });
  f.querySelectorAll<HTMLElement>('[data-unlink]').forEach(b=>b.addEventListener('click',()=>{ o.people=o.people.filter(p=>p!==b.dataset.unlink); o.dirty=true; renderPad(); }));
  // a linked name opens that person; the note is saved first and is here again when their page closes
  f.querySelectorAll<HTMLElement>('[data-open]').forEach(b=>b.addEventListener('click',()=>{ const p=byId.get(b.dataset.open!); if (!p) return; put(); select(p); }));
}
/** While a name is being typed after an @, offer who it could be. Choosing one writes the name out and links the person. */
function at(){
  const o=open, t=pad(), box=notesBody.querySelector<HTMLElement>('#noteAt'); if (!o||!t||!box) return;
  const tok=t.selectionStart===t.selectionEnd ? atToken(t.value,t.selectionStart) : null;
  const who=tok ? atMatches(tok.typed, nodes.filter(p=>p!==YOU)) : [];
  const show=!!tok && (who.length>0 || !tok.typed.includes(' '));   // once it runs past a word with nobody to offer, it was not a name
  box.hidden=!show; if (!tok||!show){ box.innerHTML=''; return; }
  box.innerHTML=who.length ? who.map(p=>`<button type="button" data-at="${esc(p.id)}">${esc(p.name)}</button>`).join('') : `Nobody on your map starts with “${esc(tok.typed.trim())}”.`;
  box.querySelectorAll<HTMLElement>('[data-at]').forEach(b=>{
    b.addEventListener('pointerdown',ev=>ev.preventDefault());   // keep the keyboard up and the cursor where it is
    b.addEventListener('click',()=>{ const p=byId.get(b.dataset.at!); if (!p) return; const end=t.selectionStart, tail=t.value.slice(end);
      o.body=t.value.slice(0,tok!.from)+p.name+(/^\s/.test(tail)?'':' ')+tail; o.dirty=true; const caret=tok!.from+p.name.length+1;
      if (!o.people.includes(p.id)) o.people.push(p.id); renderPad(); const n=pad(); if (n){ n.focus(); n.setSelectionRange(caret,caret); } }); });
}
function link(id: string){ const o=open; if (!o||o.people.includes(id)) return; o.people.push(id); o.dirty=true; renderPad(); }
/** People the note names in full who are not linked yet, offered one tap away. */
function hints(){
  const o=open, box=notesBody.querySelector<HTMLElement>('#noteHints'); if (!o||!box) return;
  const ids=mentioned(o.body, nodes.filter(p=>p!==YOU)).filter(id=>!o.people.includes(id)).slice(0,4);
  box.hidden=!ids.length; if (!ids.length){ box.innerHTML=''; return; }
  box.innerHTML='You mention '+ids.map(id=>`<button type="button" data-link="${esc(id)}">${esc(byId.get(id)!.name)}</button>`).join('')+' Tap a name to link them.';
  box.querySelectorAll<HTMLElement>('[data-link]').forEach(b=>b.addEventListener('click',()=>link(b.dataset.link!)));
}

/** Speak into the note. What is heard is added after what is already written. */
function dictate(){
  const o=open; if (!o) return; const before=o.body.replace(/\s+$/,''); const join=(said: string)=>before ? before+(before.endsWith('\n')?'':' ')+said : said;
  const toNote: Hearing = {
    state(on,status){ listening=on; if (open===o) setStatus(on?status:(status==='Heard you.'?byline():status),on); },
    heard(text){ if (open!==o) return; const t=pad(); if (t){ t.value=join(text); grow(t); } },
    done(text){ if (open!==o) return; o.body=join(text.charAt(0).toUpperCase()+text.slice(1)); o.dirty=true; const t=pad(); if (t){ t.value=o.body; grow(t); } hints(); put(); setStatus(byline()); },
  };
  startHearing(toNote);
}

export function initNotes(){
  // A phone may suspend the app at any moment: keep what has been written.
  document.addEventListener('visibilitychange',()=>{ if (document.visibilityState==='hidden') put(); });
  addEventListener('pagehide',()=>put());
}
