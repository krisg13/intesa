// Turning a spoken sentence into fields with rules alone. Used wherever no model is on hand to read it.
import type { Parsed } from '@/types';

const MONS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDay = (d: Date) => `${MONS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
/** "last night" becomes a date; anything unrecognised is kept as said. */
export function whenFromPhrase(ph: string, now: Date = new Date()){
  if (!ph) return ''; ph=ph.toLowerCase(); const d=now; const back=(n: number)=>{ const x=new Date(d); x.setDate(d.getDate()-n); return x; };
  if (/last night|yesterday/.test(ph)) return fmtDay(back(1));
  if (/today|tonight|this morning|this afternoon|this evening|just now|earlier/.test(ph)) return fmtDay(d);
  if (/last weekend|over the weekend/.test(ph)){ let n=1; while (back(n).getDay()!==6) n++; return fmtDay(back(n)); }
  if (/last week/.test(ph)) return `${MONS[back(7).getMonth()]} ${back(7).getFullYear()}`;
  if (/last month/.test(ph)) return `${MONS[back(30).getMonth()]} ${back(30).getFullYear()}`;
  const m=ph.match(/(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/); if (m){ const idx=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(m[1]); let n=1; while (back(n).getDay()!==idx) n++; return fmtDay(back(n)); }
  return ph.replace(/^on /,'');
}
const tc = (s: string) => s.trim().replace(/\s+/g,' ').split(' ').map(w=>/^(of|and|the|at|de|la|von|van)$/.test(w)?w:w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
export function ruleParse(raw: string, now: Date = new Date()): Parsed {
  const t=(' '+raw.replace(/\s+/g,' ').trim()+' '); const low=t.toLowerCase();
  const grab=(re: RegExp, orig=true)=>{ const m=low.match(re); if (!m||!m[1]) return ''; const at=m.index!+m[0].indexOf(m[1]); return (orig?t:low).slice(at,at+m[1].length).trim(); };
  const END = "(?= with | at | and | who | they | she | he | last | yesterday| today| tonight| this | on | through | via | introduced | thanks to |,|\\.|;|$)";
  const when = grab(new RegExp("\\b(last night|yesterday(?: evening| morning)?|this (?:morning|afternoon|evening)|tonight|today|just now|last week(?:end)?|over the weekend|last month|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\\b"), false);
  let name = grab(new RegExp("\\b(?:met|meet|ran into|bumped into|had (?:coffee|lunch|dinner|drinks) with|sat next to)\\s(?!them\\b|him\\b|her\\b|this\\b|that\\b|a\\b|an\\b|someone\\b|somebody\\b|up\\b|with\\b)([a-z][a-z'\\-]+(?: [a-z][a-z'\\-]+){0,2}?)"+END));
  if (!name) name = grab(new RegExp("\\b(?:named|called|name is|name's|his name|her name|their name)\\s(?:is )?([a-z][a-z'\\-]+(?: [a-z][a-z'\\-]+){0,2}?)"+END));
  const where = grab(new RegExp("(?<!work(?:s|ed|ing)? )(?<!job )\\bat (?:the |a |an )?([a-z0-9][a-z0-9'&\\-\\. ]*?)"+END));
  let through = grab(new RegExp("\\b(?:with|through|via|introduced by|thanks to|alongside)\\s(?!the\\b|a\\b|an\\b|my\\b|some\\b)([a-z][a-z'\\-]+(?: [a-z][a-z'\\-]+){0,2}?)"+END));
  if (through && name && through.toLowerCase()===name.toLowerCase()){ const rest=low.slice(low.indexOf(' with '+through.toLowerCase()+' ')+1+5+through.length); const m2=rest.match(new RegExp("\\b(?:with|through|via|introduced by|thanks to|alongside)\\s(?!the\\b|a\\b|an\\b|my\\b|some\\b)([a-z][a-z'\\-]+(?: [a-z][a-z'\\-]+){0,2}?)"+END)); through = m2 ? t.slice(t.length-rest.length+m2.index!+m2[0].indexOf(m2[1]), t.length-rest.length+m2.index!+m2[0].indexOf(m2[1])+m2[1].length).trim() : ''; }
  const company = grab(new RegExp("\\b(?:works?|working|worked|job) (?:at|for|with)\\s(?:the |a |an )?([a-z0-9][a-z0-9&\\.' \\-]*?)(?= and | as | in | on | doing | who | where |,|\\.|;|$)"));
  const title = grab(new RegExp("\\b(?:works? as|is|she's|he's|they're|she is|he is|they are)\\s(?:a |an |the )?([a-z][a-z\\- ]{2,40}?)\\s(?:at|for|with)\\s"));
  const reason = grab(new RegExp("\\b(?:interesting|notable|worth knowing|worth remembering|memorable|relevant|useful) (?:to me )?because\\s(.+?)(?:\\.|;|$)"));
  return { name:name?tc(name):'', where:where?tc(where):'', when:whenFromPhrase(when, now), through:through?tc(through):'', company:company?tc(company):'', title:title?title.charAt(0).toUpperCase()+title.slice(1):'', reason:reason?reason.charAt(0).toUpperCase()+reason.slice(1):'' };
}
