// The Suggestions page: pairs worth introducing.
import { flyTo } from '@/graph/interact';
import { suggestions } from '@/model';
import { view } from '@/state';
import { esc, sugBody } from '@/ui/dom';
import { why } from '@/ui/panel';
import { setSug } from '@/ui/select';

export function renderSug(){
  sugBody.innerHTML = `<h2>Suggested introductions</h2><p class="lede">People in your network who have never been introduced, ranked by how much ground they share. Hover to see the tie, click to keep it.</p><section>
    ${suggestions.map((s,i)=>`<button class="sug" data-i="${i}"><span class="idx">${i+1}</span><span class="n">${esc(s.a.name)}<em>&amp;</em>${esc(s.b.name)}</span><span class="why">${why(s.s)}</span></button>`).join('')}</section>`;
  sugBody.querySelectorAll<HTMLElement>('.sug').forEach(b=>{ const s=suggestions[+b.dataset.i!];
    b.addEventListener('mouseenter',()=>setSug(s)); b.addEventListener('mouseleave',()=>{ if(!b.classList.contains('on')) setSug(sugBody.querySelector('.sug.on')?suggestions[+sugBody.querySelector<HTMLElement>('.sug.on')!.dataset.i!]:null); });
    b.addEventListener('click',()=>{ const on=b.classList.toggle('on'); sugBody.querySelectorAll('.sug.on').forEach(e=>{ if(e!==b) e.classList.remove('on'); }); setSug(on?s:null); if(on){ flyTo((s.a.x+s.b.x)/2,(s.a.y+s.b.y)/2,Math.max(view.transform.k,1.1)); } }); });
}
