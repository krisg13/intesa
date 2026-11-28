// Adding someone by voice. Speech becomes a sentence; the sentence becomes fields in the add form, for you to check.
// In the phone app the recogniser is native; in a browser it is the Web Speech API. Claude reads the sentence inside
// the artifact viewer; rules read it everywhere else.
import { findPerson, listenTerms } from '@/model';
import { SR, Speech, canListen, type BrowserRecognition, type SpeechEvent } from '@/native';
import { view } from '@/state';
import type { Parsed } from '@/types';
import { el, panelBody } from '@/ui/dom';
import { renderEdit, startNew } from '@/ui/edit';
import { ruleParse, whenFromPhrase } from '@/voice/parse';

let rec: BrowserRecognition | null=null, nativeOn=false;
function startVoice(){
  startNew(); view.dictate={text:'',listening:false,status:''}; renderEdit(view.editing!);
  if (canListen) listen(); else { view.dictate.status='This browser cannot listen. Type what you would have said, then fill in from it.'; updateDictate(); panelBody.querySelector<HTMLElement>('.heard')!.focus(); }
}
/** Show the current status line and what has been heard so far. */
function updateDictate(){ const box=panelBody.querySelector('.dictate'); if (!box||!view.dictate) return; const st=box.querySelector('.status')!; st.textContent=view.dictate.status||''; st.classList.toggle('live',!!view.dictate.listening); const h=box.querySelector<HTMLTextAreaElement>('.heard')!; if (document.activeElement!==h){ h.value=view.dictate.text||''; h.style.height='auto'; h.style.height=(h.scrollHeight+2)+'px'; } const ag=box.querySelector('#againBtn'); if (ag) ag.textContent=view.dictate.listening?'Stop listening':'Listen again'; }
export function stopListening(){ if (Speech && nativeOn){ nativeOn=false; Speech.stop().catch(()=>{}); } if (rec){ try{ rec.onend=null; rec.stop(); }catch(e){} rec=null; } if (view.dictate){ view.dictate.listening=false; } }
export function listen(){
  if (!view.dictate) return; stopListening();
  if (Speech){ nativeOn=true; view.dictate.listening=true; view.dictate.status='Listening…'; updateDictate(); Speech.start({terms:listenTerms(), locale:navigator.language||'en-US'}).catch(()=>onNative('error',{})); return; }
  if (!SR) return;
  try{
    rec=new SR(); rec.lang=navigator.language||'en-US'; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
    let finalText='';
    rec.onresult=e=>{ const d=view.dictate; if (!d) return; let t=''; for (let i=0;i<e.results.length;i++){ t+=e.results[i][0].transcript; if (e.results[i].isFinal) finalText=t; } d.text=t; updateDictate(); };
    rec.onerror=e=>{ const d=view.dictate; if (!d) return; d.listening=false; d.status = e.error==='not-allowed'||e.error==='service-not-allowed' ? 'The microphone is blocked here. Type it instead, or open Intesa in its own tab.' : e.error==='no-speech' ? 'Heard nothing. Listen again, or type it.' : 'Could not hear you. Type it instead.'; updateDictate(); };
    rec.onend=()=>{ rec=null; const d=view.dictate; if (!d) return; d.listening=false; const t=(finalText||d.text||'').trim(); if (t){ d.status='Heard you.'; updateDictate(); applyUtterance(t); } else { if (!d.status||d.status==='Listening…') d.status='Heard nothing. Listen again, or type it.'; updateDictate(); } };
    rec.start(); view.dictate.listening=true; view.dictate.status='Listening…'; updateDictate();
  }catch(e){ if (view.dictate){ view.dictate.listening=false; view.dictate.status='The microphone is unavailable. Type it instead.'; } updateDictate(); }
}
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
/** What the phone's recogniser reports while it listens. */
function onNative(type: SpeechEvent, ev: { message?: string; text?: string }){
  const d=view.dictate; if (!d) return;
  if (type==='status'){ d.status=ev.message||''; updateDictate(); }
  else if (type==='partial'){ d.text=ev.text||''; updateDictate(); }
  else if (type==='final'){ nativeOn=false; d.listening=false; const t=(ev.text||d.text||'').trim(); if (t){ d.status='Heard you.'; updateDictate(); applyUtterance(t); } else { d.status='Heard nothing. Listen again, or type it.'; updateDictate(); } }
  else if (type==='error'){ nativeOn=false; d.listening=false; d.status=ev.message||'Could not hear you. Type it instead.'; updateDictate(); }
}
export function initVoice(){
  if (Speech) for (const type of ['status','partial','final','error'] as const) Speech.addListener(type, e=>onNative(type,e));
  el('voiceBtn').addEventListener('click',startVoice);
  el('bSpeak').addEventListener('click',startVoice);
}
