// Switching views, the theme, the phone's bottom bar, and the sheet's swipe gestures.
import { mapFit, themeBtn } from '@/graph/draw';
import { fitK, flyTo } from '@/graph/interact';
import { applyMode } from '@/graph/sim';
import { view } from '@/state';
import { el, hint, isPhone, listPanel, notesPanel, page, panel, q, results, sheet, syncEmpty } from '@/ui/dom';
import { cancelEdit } from '@/ui/edit';
import { renderList } from '@/ui/list';
import { closeNote, renderNotes } from '@/ui/notes';
import { select, setSug } from '@/ui/select';

const mWeb=el('mWeb'), mMap=el('mMap'), mList=el('mList'), mNotes=el('mNotes');
function setMode(m: 'web' | 'map'){ view.mode=m; mWeb.classList.toggle('on',m==='web'); mMap.classList.toggle('on',m==='map'); applyMode(); hint.classList.add('gone');
  if (m==='map'){ const f=mapFit(); flyTo(f.x,f.y,f.k); } else flyTo(0,0,fitK()); }
// the phone's bar mirrors the masthead's buttons
const bWeb=el('bWeb'), bMap=el('bMap'), bList=el('bList'), bNotes=el('bNotes');
function syncBar(){ bWeb.classList.toggle('on',mWeb.classList.contains('on')); bMap.classList.toggle('on',mMap.classList.contains('on')); bList.classList.toggle('on',mList.classList.contains('on')); bNotes.classList.toggle('on',mNotes.classList.contains('on')); }
// People and Notes are pages over the map, one at a time.
export function showNotes(open: boolean){ if (!open) closeNote(); notesPanel.hidden=!open; mNotes.classList.toggle('on',open); if (open){ showList(false); if (!panel.hidden) select(null); renderNotes(); page.scrollTop=0; sheet('full'); } syncEmpty(); }
function showList(open: boolean){ listPanel.hidden=!open; mList.classList.toggle('on',open); if (open){ showNotes(false); if (!panel.hidden) select(null); renderList(); page.scrollTop=0; sheet('full'); } syncEmpty(); }
/** Home: the map you start on, with nothing open, nothing searched and the whole network in view. An unsaved form is dropped, as Cancel would. */
export function goHome(){
  if (view.editing) cancelEdit();
  showNotes(false); showList(false); select(null); setSug(null);
  results.hidden=true; q.blur(); if (q.value){ q.value=''; q.dispatchEvent(new Event('input',{bubbles:true})); }
  if (view.mode!=='web') setMode('web'); else flyTo(0,0,fitK());
  page.scrollTop=0;
}
// the sheet: swipe up to read, down to put away; a tap on the handle toggles
let sy: number | null=null, sState: string | undefined='', sTop=0;
function closeSheet(){ if (view.editing) return;
  if (!panel.hidden && !(listPanel.hidden && notesPanel.hidden)){ select(null); return; }   // back to the list or the note first
  if (!notesPanel.hidden) showNotes(false); if (!listPanel.hidden) showList(false); if (!panel.hidden) select(null); }
export function initModes(){
el('home').addEventListener('click',goHome);
el('homeWide').addEventListener('click',goHome);
mWeb.addEventListener('click',()=>setMode('web'));
mMap.addEventListener('click',()=>setMode('map'));
mNotes.addEventListener('click',()=>showNotes(!!notesPanel.hidden));
el('closeNotes').addEventListener('click',()=>showNotes(false));
mList.addEventListener('click',()=>showList(!!listPanel.hidden));
el('closeList').addEventListener('click',()=>showList(false));
el('closePanel').addEventListener('click',()=>select(null));
themeBtn.addEventListener('click',()=>{ document.documentElement.dataset.theme = view.tokens.light?'dark':'light'; });
bWeb.addEventListener('click',()=>mWeb.click());
bMap.addEventListener('click',()=>mMap.click());
bNotes.addEventListener('click',()=>mNotes.click());
bList.addEventListener('click',()=>mList.click());
new MutationObserver(syncBar).observe(document.querySelector('.mast .modes')!,{attributes:true,subtree:true,attributeFilter:['class']});
page.addEventListener('pointerdown',e=>{ if (!isPhone()||!document.body.dataset.sheet) return; sy=e.clientY; sState=document.body.dataset.sheet; sTop=page.scrollTop; },{passive:true});
page.addEventListener('pointercancel',()=>{ sy=null; });
page.addEventListener('pointerup',e=>{ if (sy===null) return; const dy=e.clientY-sy; sy=null; const onHandle=!!(e.target as Element).closest('.handle');
  if (Math.abs(dy)<36){ if (onHandle) sheet(sState==='peek'?'full':'peek'); return; }
  if (sState==='peek'){ if (dy<0) sheet('full'); else closeSheet(); }
  else if (sState==='full' && dy>0 && (onHandle || sTop<=0) && !view.editing) sheet('peek'); });
}
