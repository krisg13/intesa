// The on-screen keyboard. On an iPhone the keyboard covers the bottom of the page without resizing it, and the system
// slides the whole page up to show the field in use, which carries the Home mark and the sheet off the screen. Here the
// page stays where it is: the sheet ends at the keyboard's top edge and scrolls the field into view inside itself.
import { page } from '@/ui/dom';

export function initKeyboard(){
  const vv=window.visualViewport; if (!vv) return;
  const root=document.documentElement; let last=-1, timer=0;
  const editable=(e: Element | null): e is HTMLElement => !!e && e instanceof HTMLElement && (e.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') || e.isContentEditable);
  const show=()=>{ const f=document.activeElement; if (!editable(f) || !page.contains(f)) return;
    const r=f.getBoundingClientRect(), p=page.getBoundingClientRect(), top=p.top+56, bottom=p.bottom-24;
    if (r.top<top) page.scrollTop-=top-r.top; else if (r.bottom>bottom) page.scrollTop+=Math.min(r.bottom-bottom, r.top-top); };
  const settle=()=>{
    // Only a keyboard takes this much; a browser toolbar sliding away does not count.
    const gap=Math.max(0, Math.round(window.innerHeight-vv.height)), kb=gap>120 && editable(document.activeElement) ? gap : 0;
    if (kb!==last){ last=kb; root.style.setProperty('--kb', kb+'px'); document.body.classList.toggle('typing', kb>0); }
    if (window.scrollY || vv.offsetTop) window.scrollTo(0,0);
    if (kb) show();
  };
  // The system moves the page a little after focus and again while the keyboard and the sheet finish moving; follow each.
  const follow=()=>{ settle(); clearTimeout(timer); timer=window.setTimeout(()=>{ settle(); timer=window.setTimeout(settle,300); },120); };
  vv.addEventListener('resize',follow); vv.addEventListener('scroll',follow);
  window.addEventListener('scroll',follow,{ passive:true });
  document.addEventListener('focusin',follow); document.addEventListener('focusout',follow);
}
