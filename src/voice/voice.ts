// Speaking to Intesa. Signed in, what you say goes to the assistant, which works out who and what you meant and
// proposes the changes (voice/ask.ts). Signed out, or when the assistant cannot be reached, there is the plain way,
// kept here: speech becomes a sentence, and rules turn the sentence into fields in the add form for you to check.
// In the phone app the recogniser is native; in a browser it is the Web Speech API.
import { findPerson } from '@/model';
import { cloud } from '@/data/cloud';
import { canListen } from '@/native';
import { view } from '@/state';
import type { Parsed } from '@/types';
import { el, panelBody } from '@/ui/dom';
import { renderEdit, startNew } from '@/ui/edit';
import { startAsk } from '@/voice/ask';
import { initHearing, startHearing, stopHearing, type Hearing } from '@/voice/listen';
import { ruleParse, whenFromPhrase } from '@/voice/parse';

/** Start speaking. With someone's page open, the assistant takes "she" and "he" to mean them. */
export function startVoice(){ if (cloud.on) startAsk(fillForm); else fillForm(''); }
/** The plain way: the add form, filled in from one sentence by rules. Given a sentence already said, it starts from that. */
function fillForm(said: string){
  startNew(); view.dictate={text:said,listening:false,status:''}; renderEdit(view.editing!);
  if (said) applyUtterance(said); else if (canListen) listen(); else { view.dictate.status='This browser cannot listen. Type what you would have said, then fill in from it.'; updateDictate(); panelBody.querySelector<HTMLElement>('.heard')!.focus(); }
}
/** Show the current status line and what has been heard so far. */
function updateDictate(){ const box=panelBody.querySelector('.dictate'); if (!box||!view.dictate) return; const st=box.querySelector('.status')!; st.textContent=view.dictate.status||''; st.classList.toggle('live',!!view.dictate.listening); const h=box.querySelector<HTMLTextAreaElement>('.heard')!; if (document.activeElement!==h){ h.value=view.dictate.text||''; h.style.height='auto'; h.style.height=(h.scrollHeight+2)+'px'; } const ag=box.querySelector('#againBtn'); if (ag) ag.textContent=view.dictate.listening?'Stop listening':'Listen again'; }
// What is heard goes to the form's sentence line, and a finished sentence is read into the fields.
const toForm: Hearing = {
  state(listening,status){ const d=view.dictate; if (!d) return; d.listening=listening; d.status=status; updateDictate(); },
  heard(text){ const d=view.dictate; if (!d) return; d.text=text; updateDictate(); },
  done(text){ if (view.dictate) applyUtterance(text); },
};
export function stopListening(){ stopHearing(); if (view.dictate){ view.dictate.listening=false; } }
export function listen(){ if (!view.dictate) return; startHearing(toForm); }
async function parseUtterance(text: string): Promise<Parsed> {
  let out: Parsed | null=null;
  try{ if (window.claude && typeof window.claude.use==='function'){ const sample=await window.claude.use('sample');
    if (sample){ const r=await sample.json(`Someone describes a person they met, in their own words. Extract fields and reply with only a JSON object with string keys: name (the person met; empty if not said), where (place or event), when (as said, e.g. "last night"), through (a person who was present or made the introduction), company (where the person works), title (their role), reason (why they are interesting, as a short phrase). Empty strings for anything not said. Keep the speaker's wording; do not invent.\n\nText: «${text}»`,{modelTier:'quick'}) as Record<string, unknown> | null;
      if (r && typeof r==='object' && !Array.isArray(r)) out={ name:String(r.name||''), where:String(r.where||''), when:whenFromPhrase(String(r.when||''))||String(r.when||''), through:String(r.through||''), company:String(r.company||''), title:String(r.title||''), reason:String(r.reason||'') }; } } }catch(e){}
  return out || ruleParse(text);
}
/** Read the sentence and fill the form's working copy from it. Nothing is saved until the person presses Save. */
export async function applyUtterance(text: string){
  if (!view.editing||!view.draft||!view.dictate) return; text=(text||'').trim(); if (!text) return;
  view.dictate.text=text; view.dictate.status='Reading it…'; updateDictate();
  const f=await parseUtterance(text); if (!view.editing||!view.draft||!view.dictate) return;
  const d=view.draft, got: string[]=[];
  if (f.name){ d.name=f.name; got.push('name'); }
  if (f.where){ d.where=f.where; got.push('where'); }
  if (f.when){ d.when=f.when; got.push('when'); }
  if (f.company){ d.company=f.company; got.push('company'); }
  if (f.title){ d.title=f.title; got.push('title'); }
  let unmatched='';
  if (f.through){ const p=findPerson(f.through, view.editing); if (p){ d.links.add(p.id); got.push('through '+p.name.split(' ')[0]); } else unmatched=f.through; }
  const lc = (x: string) => (x.length>1 && x.charAt(1)===x.charAt(1).toLowerCase()) ? x.charAt(0).toLowerCase()+x.slice(1) : x;
  const bits: string[]=[]; if (f.reason) bits.push(`Interesting because ${lc(f.reason.replace(/\.$/,''))}.`); if (unmatched) bits.push(`Met with ${unmatched}.`);
  if (bits.length){ d.note={k:'Background',t:bits.join(' ')}; got.push('a note'); } else d.note=null;
  view.dictate.status = got.length ? `Filled in ${got.join(', ')}. Check it, then save.` : 'Could not pick out any fields. Edit the sentence, or fill the form by hand.';
  renderEdit(view.editing);
  const nm=panelBody.querySelector<HTMLElement>('input.name'); if (nm && !d.name) nm.focus(); else { const sv=panelBody.querySelector<HTMLElement>('.act.save'); if (sv) sv.focus(); }
}
export function initVoice(){
  initHearing();
  el('voiceBtn').addEventListener('click',startVoice);
  el('bSpeak').addEventListener('click',startVoice);
}
