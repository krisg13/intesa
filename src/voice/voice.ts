// @ts-nocheck
import { listenTerms, nodes } from '@/model';
import { NATIVE, SR, canListen } from '@/native';
import { view } from '@/state';
import { addContacts } from '@/ui/contacts';
import { panelBody } from '@/ui/dom';
import { renderEdit, startNew } from '@/ui/edit';
import { ruleParse, whenFromPhrase } from '@/voice/parse';

let rec=null, nativeOn=false;
function startVoice(){
  startNew(); view.dictate={text:'',listening:false,status:''}; renderEdit(view.editing);
  if (canListen) listen(); else { view.dictate.status='This browser cannot listen. Type what you would have said, then fill in from it.'; updateDictate(); panelBody.querySelector('.heard').focus(); }
}
function updateDictate(){ const el=panelBody.querySelector('.dictate'); if (!el||!view.dictate) return; const st=el.querySelector('.status'); st.textContent=view.dictate.status||''; st.classList.toggle('live',!!view.dictate.listening); const h=el.querySelector('.heard'); if (document.activeElement!==h){ h.value=view.dictate.text||''; h.style.height='auto'; h.style.height=(h.scrollHeight+2)+'px'; } const ag=el.querySelector('#againBtn'); if (ag) ag.textContent=view.dictate.listening?'Stop listening':'Listen again'; }
export function stopListening(){ if (NATIVE && nativeOn){ nativeOn=false; NATIVE.stopListening(); } if (rec){ try{ rec.onend=null; rec.stop(); }catch(e){} rec=null; } if (view.dictate){ view.dictate.listening=false; } }
export function listen(){
  if (!view.dictate) return; stopListening();
  if (NATIVE){ nativeOn=true; view.dictate.listening=true; view.dictate.status='Listening…'; updateDictate(); NATIVE.startListening(JSON.stringify({terms:listenTerms(), locale:navigator.language||'en-US'})); return; }
  if (!SR) return;
  try{
    rec=new SR(); rec.lang=navigator.language||'en-US'; rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
    let finalText='';
    rec.onresult=e=>{ let t=''; for (let i=0;i<e.results.length;i++){ t+=e.results[i][0].transcript; if (e.results[i].isFinal) finalText=t; } view.dictate.text=t; updateDictate(); };
    rec.onerror=e=>{ view.dictate.listening=false; view.dictate.status = e.error==='not-allowed'||e.error==='service-not-allowed' ? 'The microphone is blocked here. Type it instead, or open Intesa in its own tab.' : e.error==='no-speech' ? 'Heard nothing. Listen again, or type it.' : 'Could not hear you. Type it instead.'; updateDictate(); };
    rec.onend=()=>{ view.dictate.listening=false; const t=(finalText||view.dictate.text||'').trim(); if (t){ view.dictate.status='Heard you.'; updateDictate(); applyUtterance(t); } else { if (!view.dictate.status||view.dictate.status==='Listening…') view.dictate.status='Heard nothing. Listen again, or type it.'; updateDictate(); } rec=null; };
    rec.start(); view.dictate.listening=true; view.dictate.status='Listening…'; updateDictate();
  }catch(e){ view.dictate.listening=false; view.dictate.status='The microphone is unavailable. Type it instead.'; updateDictate(); }
}
async function parseUtterance(text){
  let out=null;
  try{ if (window.claude && typeof claude.use==='function'){ const sample=await claude.use('sample');
    if (sample){ const r=await sample.json(`Someone describes a person they met, in their own words. Extract fields and reply with only a JSON object with string keys: name (the person met; empty if not said), where (place or event), when (as said, e.g. "last night"), through (a person who was present or made the introduction), company (where the person works), title (their role), reason (why they are interesting, as a short phrase). Empty strings for anything not said. Keep the speaker's wording; do not invent.\n\nText: «${text}»`,{modelTier:'quick'});
      if (r && typeof r==='object' && !Array.isArray(r)) out={ name:String(r.name||''), where:String(r.where||''), when:whenFromPhrase(String(r.when||''))||String(r.when||''), through:String(r.through||''), company:String(r.company||''), title:String(r.title||''), reason:String(r.reason||'') }; } } }catch(e){}
  return out || ruleParse(text);
}
function findPerson(name){ if (!name) return null; const v=name.toLowerCase(); const first=v.split(' ')[0]; const others=nodes.filter(p=>p!==view.editing);
  return others.find(p=>p.name.toLowerCase()===v) || others.find(p=>p.name.toLowerCase().startsWith(v+' ')) || (others.filter(p=>p.name.toLowerCase().split(' ')[0]===first).length===1 ? others.find(p=>p.name.toLowerCase().split(' ')[0]===first) : null); }
export async function applyUtterance(text){
  if (!view.editing||!view.draft||!view.dictate) return; text=(text||'').trim(); if (!text) return;
  view.dictate.text=text; view.dictate.status='Reading it…'; updateDictate();
  const f=await parseUtterance(text); if (!view.editing||!view.draft||!view.dictate) return;
  const d=view.draft, got=[];
  if (f.name){ d.name=f.name; got.push('name'); }
  if (f.where){ d.where=f.where; got.push('where'); }
  if (f.when){ d.when=f.when; got.push('when'); }
  if (f.company){ d.company=f.company; got.push('company'); }
  if (f.title){ d.title=f.title; got.push('title'); }
  let unmatched='';
  if (f.through){ const p=findPerson(f.through); if (p){ d.links.add(p.id); got.push('through '+p.name.split(' ')[0]); } else unmatched=f.through; }
  const lc = x => (x.length>1 && x.charAt(1)===x.charAt(1).toLowerCase()) ? x.charAt(0).toLowerCase()+x.slice(1) : x;
  const bits=[]; if (f.reason) bits.push(`Interesting because ${lc(f.reason.replace(/\.$/,''))}.`); if (unmatched) bits.push(`Met with ${unmatched}.`);
  if (bits.length){ d.note={k:'Background',t:bits.join(' ')}; got.push('a note'); } else d.note=null;
  view.dictate.status = got.length ? `Filled in ${got.join(', ')}. Check it, then save.` : 'Could not pick out any fields. Edit the sentence, or fill the form by hand.';
  renderEdit(view.editing);
  const nm=panelBody.querySelector('input.name'); if (nm && !d.name) nm.focus(); else { const sv=panelBody.querySelector('.act.save'); if (sv) sv.focus(); }
}
export function init_voice_1(){
window.intesaNativeEvent = ev => {
  if (!ev || typeof ev!=='object') return;
  if (ev.type==='contacts'){ addContacts(Array.isArray(ev.items)?ev.items:[]); return; }
  if (!view.dictate) return;
  if (ev.type==='status'){ view.dictate.status=ev.message||''; updateDictate(); }
  else if (ev.type==='partial'){ view.dictate.text=ev.text||''; updateDictate(); }
  else if (ev.type==='final'){ nativeOn=false; view.dictate.listening=false; const t=(ev.text||view.dictate.text||'').trim(); if (t){ view.dictate.status='Heard you.'; updateDictate(); applyUtterance(t); } else { view.dictate.status='Heard nothing. Listen again, or type it.'; updateDictate(); } }
  else if (ev.type==='error'){ nativeOn=false; view.dictate.listening=false; view.dictate.status=ev.message||'Could not hear you. Type it instead.'; updateDictate(); }
};
document.getElementById('voiceBtn').addEventListener('click',startVoice);
document.getElementById('bSpeak').addEventListener('click',startVoice);
}
