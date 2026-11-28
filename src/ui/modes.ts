// @ts-nocheck
import { themeBtn } from '@/graph/draw';
import { MAPH, MAPW } from '@/graph/geo';
import { fitK, flyTo } from '@/graph/interact';
import { applyMode } from '@/graph/sim';
import { view } from '@/state';
import { hint, isPhone, page, panel, scrimL, sheet, sugPanel, syncEmpty } from '@/ui/dom';
import { select, setSug } from '@/ui/select';
import { renderSug } from '@/ui/suggest';

// modes
const mWeb=document.getElementById('mWeb'), mMap=document.getElementById('mMap'), mSug=document.getElementById('mSug');
function setMode(m){ view.mode=m; mWeb.classList.toggle('on',m==='web'); mMap.classList.toggle('on',m==='map'); applyMode(); hint.classList.add('gone');
  if (m==='map') flyTo(0,0,Math.min(1,(view.W-40)/MAPW,(view.H-200)/MAPH)); else flyTo(0,0,fitK()); }
const bWeb=document.getElementById('bWeb'), bMap=document.getElementById('bMap'), bSug=document.getElementById('bSug');
function syncBar(){ bWeb.classList.toggle('on',mWeb.classList.contains('on')); bMap.classList.toggle('on',mMap.classList.contains('on')); bSug.classList.toggle('on',mSug.classList.contains('on')); }
// the sheet: swipe up to read, down to put away; a tap on the handle toggles
let sy=null, sState='', sTop=0;
function closeSheet(){ if (view.editing) return; if (!sugPanel.hidden) document.getElementById('closeSug').click(); if (!panel.hidden) select(null); }
export function init_modes_1(){
mWeb.addEventListener('click',()=>setMode('web'));
mMap.addEventListener('click',()=>setMode('map'));
mSug.addEventListener('click',()=>{ const open=sugPanel.hidden; sugPanel.hidden=!open; scrimL.classList.toggle('on',open); mSug.classList.toggle('on',open); if(open){ renderSug(); page.scrollTop=0; sheet('peek'); } else setSug(null); syncEmpty(); });
document.getElementById('closeSug').addEventListener('click',()=>{ sugPanel.hidden=true; scrimL.classList.remove('on'); mSug.classList.remove('on'); setSug(null); syncEmpty(); });
document.getElementById('closePanel').addEventListener('click',()=>select(null));
themeBtn.addEventListener('click',()=>{ document.documentElement.dataset.theme = view.tokens.light?'dark':'light'; });
bWeb.addEventListener('click',()=>mWeb.click());
bMap.addEventListener('click',()=>mMap.click());
bSug.addEventListener('click',()=>mSug.click());
new MutationObserver(syncBar).observe(document.querySelector('.mast .modes'),{attributes:true,subtree:true,attributeFilter:['class']});
page.addEventListener('pointerdown',e=>{ if (!isPhone()||!document.body.dataset.sheet) return; sy=e.clientY; sState=document.body.dataset.sheet; sTop=page.scrollTop; },{passive:true});
page.addEventListener('pointercancel',()=>{ sy=null; });
page.addEventListener('pointerup',e=>{ if (sy===null) return; const dy=e.clientY-sy; sy=null; const onHandle=!!e.target.closest('.handle');
  if (Math.abs(dy)<36){ if (onHandle) sheet(sState==='peek'?'full':'peek'); return; }
  if (sState==='peek'){ if (dy<0) sheet('full'); else closeSheet(); }
  else if (sState==='full' && dy>0 && (onHandle || sTop<=0) && !view.editing) sheet('peek'); });
}
