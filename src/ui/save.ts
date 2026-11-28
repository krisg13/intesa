// "Save to phone": a QR code the camera reads as a contact, or a .vcf download.
import qrcode from 'qrcode-generator';
import { vcard } from '@/lib/vcard';
import type { Person } from '@/types';
import { esc, panelBody } from '@/ui/dom';

function downloadVcf(n: Person){
  const blob=new Blob([vcard(n)],{type:'text/vcard;charset=utf-8'}); const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=(n.name.replace(/[^\w.-]+/g,'_')||'contact')+'.vcf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function qrSvg(text: string){
  if (typeof qrcode!=='function') return '';
  try{ qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; const q=qrcode(0,'M'); q.addData(text,'Byte'); q.make();
    const N=q.getModuleCount(); let d=''; for (let r=0;r<N;r++) for (let c=0;c<N;c++) if (q.isDark(r,c)) d+=`M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="-3 -3 ${N+6} ${N+6}" shape-rendering="crispEdges" role="img" aria-label="Contact QR code"><rect x="-3" y="-3" width="${N+6}" height="${N+6}" fill="#fff"/><path fill="#0B1733" d="${d}"/></svg>`;
  }catch(e){ return ''; }
}
/** True inside the claude.ai artifact viewer, which has no downloads and no service worker. */
export const inViewer = () => !!(window.claude && typeof window.claude.use==='function');
export function showSave(n: Person){
  const old=panelBody.querySelector('section.save'); if (old){ old.remove(); return; }
  const first=(n.name.split(' ')[0]||n.name); const svg=qrSvg(vcard(n)); const sec=document.createElement('section'); sec.className='save';
  sec.innerHTML=`<h3>Save to phone</h3>${svg?`<div class="qr">${svg}<p class="note">Point your phone’s camera at the code. It will offer to add ${esc(first)} to your contacts with ${[n.company?'company':'',n.title?'title':'',(n.workEmail||n.personalEmail)?'email':'',n.phone?'phone':''].filter(Boolean).join(', ')||'their name'}.</p></div>`:`<p class="note">The code could not be drawn here.</p>`}
    <div class="acts">${inViewer()?'':`<button type="button" class="act" id="vcfDl">Download .vcf</button>`}<button type="button" class="act" id="vcfDone">Done</button></div>`;
  (panelBody.querySelector('.deg')||panelBody.querySelector('.acts.top'))!.after(sec);
  const dl=sec.querySelector('#vcfDl'); if (dl) dl.addEventListener('click',()=>downloadVcf(n));
  sec.querySelector('#vcfDone')!.addEventListener('click',()=>sec.remove());
}
