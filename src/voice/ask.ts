// Speaking to Intesa. You say what happened; the voice function works out who and what you meant and answers with
// the changes it proposes; they are listed here in plain lines and nothing is made until you accept them.
// It can also ask one question back, or simply answer one of yours.
import type { Plan, Turn } from '../../supabase/functions/_shared/voice';
import { cloud } from '@/data/cloud';
import { dayOf, planLines } from '@/lib/todos';
import { YOU, byId } from '@/model';
import { canListen } from '@/native';
import { view } from '@/state';
import { esc, hint, page, panel, panelBody, q, results, scrimR, syncEmpty } from '@/ui/dom';
import { setFocus } from '@/ui/edit';
import { select, setSug } from '@/ui/select';
import { applyPlan } from '@/voice/apply';
import { startHearing, stopHearing, type Hearing } from '@/voice/listen';

/** One conversation: what was said, what came back, which lines were struck out. `run` goes up whenever it is dropped, so a late answer is ignored. */
let turns: Turn[]=[], plan: Plan | null=null, out=new Set<number>(), about: string | undefined, working=false, failed='', run=0;
/** Set once changes have been made: the people they touched. */
let made: { id: string; name: string }[] | null=null;
/** Called when the function cannot be used, with what was said, so the plain form can take over. */
let fallback: (text: string) => void = () => {};

const WHY: Record<string, string> = {
  no_key:'The assistant has no key yet, so it cannot read what you said.', bad_key:'The assistant’s key was refused.', no_credit:'The assistant’s account is out of credit.',
  not_allowed:'The assistant is not switched on for this account.', busy:'The assistant is busy. Try again in a moment.', slow:'That took too long. Try again.',
  offline:'Could not reach the assistant. Check your connection.', signed_out:'Sign in to use the assistant.' };

const heardBox = () => panelBody.querySelector<HTMLTextAreaElement>('.heard');
function status(text: string, live=false){ const d=view.dictate; if (!d) return; d.status=text; d.listening=live; const s=panelBody.querySelector('.ask .status'); if (s){ s.textContent=text; s.classList.toggle('live',live||working); } const b=panelBody.querySelector('#askSpeak'); if (b) b.textContent=live?'Stop listening':plan||turns.length?'Speak again':'Speak'; }

const toAsk: Hearing = {
  state(on,text){ if (view.dictate) status(on?text:(text==='Heard you.'?'':text),on); },
  heard(text){ const d=view.dictate; if (!d) return; d.text=text; const h=heardBox(); if (h){ h.value=text; grow(h); } },
  done(text){ if (view.dictate) send(text); },
};
const grow = (t: HTMLTextAreaElement) => { t.style.height='auto'; t.style.height=(t.scrollHeight+2)+'px'; };

/** Open the page and start listening, or wait for typing where there is no microphone. */
export function startAsk(onFallback: (text: string) => void){
  fallback=onFallback; run++; turns=[]; plan=null; out=new Set(); made=null; working=false; failed='';
  about = view.selected && view.selected!==YOU ? view.selected.id : undefined;
  setFocus(true); results.hidden=true; q.value=''; view.matchSet=null; setSug(null); view.selected=null; view.pathNodes=new Set(); view.pathLinks=new Set(); view.pathIdx=new Map(); view.pathSeq=[]; hint.classList.add('gone');
  view.dictate={ text:'', listening:false, status:'' };
  panel.hidden=false; scrimR.classList.add('on'); syncEmpty(); page.scrollTop=0; render();
  if (canListen) startHearing(toAsk); else heardBox()?.focus();
}
function close(){ run++; stopHearing(); select(null); }

/** Ask what the words mean. A question that was asked back is answered by the next thing said. */
async function send(text: string){
  text=text.trim(); const d=view.dictate; if (!d||!text||working) return;
  const said=text.charAt(0).toUpperCase()+text.slice(1);
  // Saying it again, or editing it, replaces what was said last; an answer to a question is added after the question.
  if (turns.length && turns[turns.length-1].who==='you') turns[turns.length-1].text=said; else turns.push({ who:'you', text:said });
  d.text=said; plan=null; out=new Set(); failed=''; working=true; const mine=++run; render(); status('Working it out…');
  const now=new Date();
  const res=await cloud.ask({ turns, today:dayOf(now), weekday:now.toLocaleDateString('en-US',{ weekday:'long' }), about });
  if (mine!==run||!view.dictate) return;
  working=false; view.dictate.status='';
  if (!res.plan){ failed=WHY[res.error||'']||'Something went wrong working that out.'; render(); return; }
  plan=res.plan;
  if (plan.ask){ turns.push({ who:'intesa', text:plan.say }); view.dictate.text=''; render(); if (canListen) startHearing(toAsk); else heardBox()?.focus(); return; }
  render();
}

function accept(){
  if (!plan) return; const chosen=plan.actions.filter((_,i)=>!out.has(i)); if (!chosen.length) return;
  const touched=applyPlan(chosen); run++;
  // One person: go straight to their page, where the new note or to-do is. Several: say who, and let any be opened.
  if (touched.length===1){ select(touched[0]); return; }
  made=touched.map(p=>({ id:p.id, name:p.name })); render();
}

function render(){
  const d=view.dictate; if (!d) return;
  const question=plan?.ask ? plan.say : '';
  const adding=new Map<string, string>(); for (const a of plan?.actions||[]) if (a.do==='add_person') adding.set(a.ref,a.name);
  const lines=plan && !plan.ask ? planLines(plan.actions, ref=>byId.get(ref)?.name || adding.get(ref) || '') : [];
  const earlier=turns.slice(0, plan?.ask ? turns.length : -1).filter(t=>t.who==='you').map(t=>t.text);
  // People are listed only beside an answer; beside proposed changes the lines already name everyone.
  const shown=lines.length ? [] : (plan?.show||[]).map(id=>byId.get(id)).filter(p=>!!p).map(p=>p!);
  const people=(list: { id: string; name: string; sub?: string }[])=>`<div class="plist">${list.map(p=>`<button type="button" class="pl" data-open="${esc(p.id)}"><span class="n">${esc(p.name)}</span>${p.sub?`<span class="m">${esc(p.sub)}</span>`:''}</button>`).join('')}</div>`;
  if (made){
    panelBody.innerHTML=`<form class="edit ask" autocomplete="off"><h2>Done</h2>
      <p class="lede">${made.length?'Open anyone to see what was added.':'It is on your map.'}</p>${people(made)}
      <div class="acts"><button type="button" class="act save" id="askClose">Close</button><button type="button" class="act" id="askAgain">${canListen?'Speak again':'Another'}</button></div></form>`;
  } else {
    panelBody.innerHTML=`<form class="edit ask" autocomplete="off">
      ${earlier.length?`<p class="note before">${earlier.map(esc).join(' ')}</p>`:''}
      <div class="dictate">
        <p class="status${d.listening||working?' live':''}">${esc(d.status||'')}</p>
        ${question?`<p class="said">${esc(question)}</p>`:''}
        <textarea class="heard" rows="2" placeholder="${question?'Your answer':'Had lunch with Maya Chen yesterday. She is moving to Austin in March. Remind me to send her the deck by Friday.'}" aria-label="What you said">${esc(d.text||'')}</textarea>
        <div class="acts">${canListen?`<button type="button" class="act" id="askSpeak">${d.listening?'Stop listening':plan||turns.length?'Speak again':'Speak'}</button>`:''}<button type="button" class="act" id="askSend">${plan&&!plan.ask?'Work it out again':'Work it out'}</button>${plan&&!plan.ask?'':`<button type="button" class="act cancel" id="askCancel">Cancel</button>`}</div>
      </div>
      ${failed?`<p class="note warn">${esc(failed)}</p><div class="acts"><button type="button" class="act" id="askForm">Fill in a form instead</button></div>`:''}
      ${plan && !plan.ask ? `${plan.say?`<p class="said">${esc(plan.say)}</p>`:''}
        ${shown.length?people(shown.map(p=>({ id:p.id, name:p.name, sub:[[p.title,p.company].filter(Boolean).join(' at '),p.city].filter(Boolean).join(', ') }))):''}
        ${lines.length?`<p class="note">Tap a line to leave it out.</p><div class="plist picks">${lines.map((l,i)=>`<button type="button" class="pl${out.has(i)?' out':''}" data-i="${i}"><span class="n">${esc(l.n)}</span>${l.m?`<span class="m">${esc(l.m)}</span>`:''}</button>`).join('')}</div>`:''}
        <div class="acts">${lines.length?`<button type="button" class="act save" id="askDo">Do it</button>`:''}<button type="button" class="act${lines.length?' cancel':' save'}" id="askCancel">${lines.length?'Cancel':'Close'}</button></div>` : ''}
    </form>`;
  }
  const f=panelBody.querySelector<HTMLFormElement>('form')!; f.addEventListener('submit',ev=>ev.preventDefault());
  const on=(id: string, fn: () => void)=>f.querySelector('#'+id)?.addEventListener('click',fn);
  const h=heardBox(); if (h){ grow(h);
    h.addEventListener('input',()=>{ d.text=h.value; grow(h); });
    h.addEventListener('keydown',ev=>{ if (ev.key==='Enter' && !ev.shiftKey){ ev.preventDefault(); send(h.value); } }); }
  on('askSpeak',()=>{ if (d.listening){ stopHearing(); status(''); } else if (!working) startHearing(toAsk); });
  on('askSend',()=>{ stopHearing(); if (h) send(h.value); });
  on('askCancel',close); on('askClose',close);
  on('askAgain',()=>startAsk(fallback));
  on('askForm',()=>{ const text=turns.filter(t=>t.who==='you').map(t=>t.text).join(' '); run++; stopHearing(); fallback(text); });
  on('askDo',accept);
  f.querySelector('.picks')?.addEventListener('click',ev=>{ const b=(ev.target as Element).closest<HTMLElement>('.pl'); if (!b) return; const i=+b.dataset.i!; if (out.has(i)) out.delete(i); else out.add(i); b.classList.toggle('out',out.has(i));
    const go=f.querySelector<HTMLButtonElement>('#askDo'); if (go) go.disabled=out.size===lines.length; });
  f.querySelectorAll<HTMLElement>('[data-open]').forEach(b=>b.addEventListener('click',()=>{ const p=byId.get(b.dataset.open!); if (p){ run++; select(p); } }));
}
