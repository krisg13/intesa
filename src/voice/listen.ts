// Listening, on its own: start, hear words as they come, stop. The add-person form and the note editor both use it.
// In the phone app the recogniser is native; in a browser it is the Web Speech API.
import { listenTerms } from '@/model';
import { SR, Speech, type BrowserRecognition, type SpeechEvent } from '@/native';

/** Whoever is being dictated to. */
export interface Hearing {
  /** Listening started or stopped, with a line to show the person. */
  state(listening: boolean, status: string): void;
  /** The words so far. */
  heard(text: string): void;
  /** Listening ended and something was said. */
  done(text: string): void;
}

const NOTHING='Heard nothing. Listen again, or type it.';
let who: Hearing | null=null, rec: BrowserRecognition | null=null, nativeOn=false, sofar='';
const dropBrowser=()=>{ if (rec){ try{ rec.onend=null; rec.stop(); }catch(e){} rec=null; } };

export function startHearing(h: Hearing){
  dropBrowser(); who=h; sofar='';
  if (Speech){ nativeOn=true; h.state(true,'Listening…'); Speech.start({terms:listenTerms(), locale:navigator.language||'en-US'}).catch(()=>onNative('error',{})); return; }
  if (!SR){ who=null; return; }
  try{
    const r=new SR(); rec=r; r.lang=navigator.language||'en-US'; r.interimResults=true; r.continuous=false; r.maxAlternatives=1;
    let finalText='', status='Listening…';
    r.onresult=e=>{ let t=''; for (let i=0;i<e.results.length;i++){ t+=e.results[i][0].transcript; if (e.results[i].isFinal) finalText=t; } sofar=t; h.heard(t); };
    r.onerror=e=>{ status = e.error==='not-allowed'||e.error==='service-not-allowed' ? 'The microphone is blocked here. Type it instead, or open Intesa in its own tab.' : e.error==='no-speech' ? NOTHING : 'Could not hear you. Type it instead.'; h.state(false,status); };
    r.onend=()=>{ rec=null; if (who===h) who=null; const t=(finalText||sofar||'').trim(); if (t){ h.state(false,'Heard you.'); h.done(t); } else h.state(false, status==='Listening…' ? NOTHING : status); };
    r.start(); h.state(true,'Listening…');
  }catch(e){ rec=null; who=null; h.state(false,'The microphone is unavailable. Type it instead.'); }
}
/** Stop. The phone's recogniser still reports what it heard, so a spoken sentence is not lost; a browser's is simply dropped. */
export function stopHearing(){
  if (Speech && nativeOn){ nativeOn=false; Speech.stop().catch(()=>{}); }
  if (rec){ dropBrowser(); who=null; }
}
/** What the phone's recogniser reports while it listens. */
function onNative(type: SpeechEvent, ev: { message?: string; text?: string }){
  const h=who; if (!h) return;
  if (type==='status') h.state(true,ev.message||'');
  else if (type==='partial'){ sofar=ev.text||''; h.heard(sofar); }
  else if (type==='final'){ nativeOn=false; who=null; const t=(ev.text||sofar||'').trim(); if (t){ h.state(false,'Heard you.'); h.done(t); } else h.state(false,NOTHING); }
  else if (type==='error'){ nativeOn=false; who=null; h.state(false,ev.message||'Could not hear you. Type it instead.'); }
}
export function initHearing(){
  if (Speech) for (const type of ['status','partial','final','error'] as const) Speech.addListener(type, e=>onNative(type,e));
}
