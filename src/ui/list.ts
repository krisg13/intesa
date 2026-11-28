// The People list: everyone on the map, A to Z, for when you just want to find someone by eye.
import { animate } from '@/graph/draw';
import { RING, YOU, byId, nodes } from '@/model';
import { view } from '@/state';
import { esc, listBody, listPanel, page, panel, sheet } from '@/ui/dom';
import { select } from '@/ui/select';

/** The heading a name files under: its first letter without accents, or # for anything else. */
export const initial = (name: string) => { const c=name.trim().charAt(0).normalize('NFD').charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };

export function renderList(){
  const people = nodes.filter(n=>n!==YOU).sort((a,b)=>a.name.localeCompare(b.name));
  let letter='';
  const rows = people.map(n=>{
    const L=initial(n.name); const head = L!==letter ? `<h4>${L}</h4>` : ''; letter=L;
    const sub=[[n.title,n.company].filter(Boolean).join(' at '), n.city].filter(Boolean).join(', ');
    return `${head}<button class="pl" data-id="${esc(n.id)}"><span class="n">${esc(n.name)}</span><span class="ring">${RING[n.degree].toLowerCase()}</span>${sub?`<span class="m">${esc(sub)}</span>`:''}</button>`; }).join('');
  listBody.innerHTML = `<h2>People</h2>
    <p class="lede">${people.length ? `${people.length} ${people.length===1?'person':'people'}, A to Z. Choose anyone to open their page.` : 'Nobody yet. Add someone by voice, by hand, or from your contacts.'}</p>
    <div class="plist">${rows}</div>`;
  listBody.querySelectorAll<HTMLElement>('.pl').forEach(b=>{ const n=byId.get(b.dataset.id!); if (!n) return;
    b.addEventListener('click',()=>{ place={ top:page.scrollTop, sheet:document.body.dataset.sheet }; select(n); });
    // with a mouse, pointing at a name finds them on the map; a finger has no such thing as pointing
    b.addEventListener('pointerenter',ev=>{ if (ev.pointerType==='mouse'){ view.hover=n; animate(400); } }); b.addEventListener('pointerleave',()=>{ if (view.hover===n){ view.hover=null; animate(400); } }); });
}

// Where the list was when someone was opened from it, so closing their page puts you back on the same line.
let place: { top: number; sheet: string | undefined } | null = null;
export function initList(){
  new MutationObserver(()=>{ if (!panel.hidden || listPanel.hidden || !place) return; const p=place; place=null;
    if (p.sheet==='full') sheet('full'); page.scrollTop=p.top; }).observe(panel,{attributes:true,attributeFilter:['hidden']});
}
