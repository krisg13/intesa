// @ts-nocheck

export function socialUrl(v,base){ v=String(v||'').trim(); if (/^https?:\/\//i.test(v)) return v; if (/^[\w.-]+\.[a-z]{2,}\//i.test(v)) return 'https://'+v; return base+v.replace(/^@/,'').replace(/^\/+/,''); }
// vCard: what the phone understands
export function vcard(n){
  const v=x=>String(x||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  const parts=n.name.trim().split(/\s+/); const first=parts.shift()||''; const last=parts.join(' ');
  const note=['Added from Intesa', n.where?`Met at ${n.where}${n.when?', '+n.when:''}`:'', n.school?'School: '+n.school:'', n.tags.length?'Interests: '+n.tags.join(', '):''].filter(Boolean).join('. ');
  return ['BEGIN:VCARD','VERSION:3.0',`N:${v(last)};${v(first)};;;`,`FN:${v(n.name)}`, n.company?`ORG:${v(n.company)}`:'', n.title?`TITLE:${v(n.title)}`:'', n.workEmail?`EMAIL;TYPE=INTERNET,WORK:${v(n.workEmail)}`:'', n.personalEmail?`EMAIL;TYPE=INTERNET,HOME:${v(n.personalEmail)}`:'', n.phone?`TEL;TYPE=CELL:${v(n.phone)}`:'', ...[['linkedin','linkedin','https://www.linkedin.com/in/'],['facebook','facebook','https://www.facebook.com/'],['instagram','instagram','https://www.instagram.com/'],['xhandle','twitter','https://x.com/']].filter(([k])=>n[k]).map(([k,type,base])=>`X-SOCIALPROFILE;TYPE=${type}:${v(socialUrl(n[k],base))}`), n.city?`ADR;TYPE=WORK:;;;${v(n.city)};;;`:'', `NOTE:${v(note)}`, `X-INTESA-ID:${n.id}`,'END:VCARD',''].filter(x=>x!=='' || false).join('\r\n')+'\r\n';
}
