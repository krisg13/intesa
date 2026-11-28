// A made-up network for anyone not signed in: 100 people in three rings, the same on every load.
import { R, chance, pick } from '@/lib/random';
import { asNode, links, lkey, nodes, sid, tie } from '@/model';
import type { Person } from '@/types';

type SamplePerson = Person & { anchors: string[] };

const CITY_W = ['Austin','Austin','Austin','San Francisco','San Francisco','New York','New York','London','Chicago','Los Angeles','Denver','Toronto','Berlin','Singapore','Miami','Seattle','Boston','Sydney','São Paulo','Tokyo'];
const COMPANIES = ['Stripe','Figma','Notion','Goldman Sachs','McKinsey','Sequoia','Anduril','Shopify','Ramp','Deloitte','Airbnb','Patagonia','Oracle','Tesla','Rivian','Bain','a16z','Databricks','Dell','Indeed'];
const SCHOOLS = ['Michigan','Stanford','UT Austin','MIT','Columbia','Berkeley','Oxford','Georgia Tech','Northwestern','Waterloo'];
const TAGS = ['fintech','climate','design','sailing','venture','marathons','AI','real estate','cycling','jazz','hardware','policy','biotech','surfing','chess','wine','crypto','film'];
const TITLES = ['Founder','CEO','VP Sales','Product Lead','Partner','Engineer','Designer','GM','Head of Growth','Analyst','Investor','Operator','CFO','Recruiter','Architect','Director'];
const FIRST = ['Maya','Daniel','Priya','Marcus','Elena','Tomás','Aisha','Jonah','Sofia','Wei','Noah','Leila','Arjun','Grace','Mateo','Hana','Theo','Zara','Felix','Nadia','Omar','Ingrid','Kai','Rosa','Samir','Lucía','Ezra','Yuki','Ravi','Clara','Dev','Imani','Luca','Mira','Oscar','Tessa','Bo','Anya','Jude','Nia','Rex','Sana'];
const LAST = ['Chen','Okafor','Patel','Reyes','Novak','Brandt','Haddad','Kim','Moreau','Zhang','Silva','Lindqvist','Rao','Walsh','Costa','Sato','Becker','Ali','Meyer','Dubois','Nasser','Olsen','Tanaka','Vega','Khan','Ortega','Blum','Mori','Iyer','Fischer','Mehta','Adeyemi','Russo','Kapoor','Hansen','Byrne','Lam','Petrov','Ellis','Osei','Carver','Malik'];
const used = new Set<string>();
let firsts: SamplePerson[] = [], seconds: SamplePerson[] = [];

function person(degree: number): SamplePerson {
  let n: string; do { n = pick(FIRST)+' '+pick(LAST) } while (used.has(n)); used.add(n);
  const tags = new Set<string>(); while (tags.size < 2 + (chance(.4)?1:0)) tags.add(pick(TAGS));
  const srcPool = degree===1 ? ['iOS Contacts','LinkedIn','Gmail','Outlook','Instagram','Facebook'] : ['LinkedIn','Facebook','Instagram'];
  const sources = new Set([pick(srcPool)]); if (chance(.7)) sources.add(pick(srcPool)); if (degree===1 && chance(.5)) sources.add(pick(srcPool));
  return asNode({ id:'p'+nodes.length, name:n, title:pick(TITLES), company:pick(COMPANIES), school:pick(SCHOOLS), city:pick(CITY_W), tags:[...tags], degree, sources:[...sources], anchors:[] }) as SamplePerson;
}

/** Fill the map with the sample people and their ties. */
export function buildSample(){
firsts = [];
for (let i=0;i<24;i++){ const p = person(1); if (i<5) p.school='Michigan'; if (i>=5&&i<10) p.city='Austin'; if (i>=10&&i<14) p.company=COMPANIES[i%4]; firsts.push(p); nodes.push(p); links.push(tie('you',p.id)); }
for (let i=0;i<firsts.length;i++) for (let j=i+1;j<firsts.length;j++){ const a=firsts[i], b=firsts[j]; if ((a.company===b.company||a.school===b.school&&chance(.5)) && chance(.6)) links.push(tie(a.id,b.id)); }
firsts.forEach(p=>{ p.ring=1; });
const PLACES=[['SXSW 2025','Mar 2025'],['Capital Factory','Jan 2025'],['a wedding in Tulum','Oct 2024'],['Michigan homecoming','Sep 2025'],['Austin Cycling Club','Jun 2025'],['YPO forum','Feb 2025'],['Formula 1 weekend','Oct 2025'],['the Driskill bar','Aug 2025'],['a16z founder dinner','May 2025'],['Stanford GSB reunion','Apr 2025']];
firsts.filter((p,i)=>i%2===0).slice(0,10).forEach((p,i)=>{ p.where=PLACES[i][0]; p.when=PLACES[i][1]; });
// Seen: people who turned up in your threads, invites or group texts through someone you know, never addressed directly.
const MON0 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov']; const rdate = () => `${MON0[Math.floor(R()*11)]} ${1+Math.floor(R()*27)}`;
seconds = [];
for (let i=0;i<66;i++){
  const p = person(2); p.ring=2; const a = pick(firsts); p.anchors.push(a.id);
  const r = R(); if (r<.4) p.company=a.company; else if (r<.65) p.school=a.school; else if (r<.85) p.city=a.city;
  const h = R(); p.via = h<.55 ? {id:a.id,how:'cc',n:1+Math.floor(R()*6),last:rdate()} : h<.85 ? {id:a.id,how:'invite',n:1+Math.floor(R()*4),last:rdate()} : {id:a.id,how:'group',last:rdate()};
  p.sources = p.via.how==='cc' ? [chance(.6)?'Gmail':'Outlook'] : p.via.how==='invite' ? ['Calendar'] : ['iMessage'];
  links.push(tie(a.id,p.id));
  if (chance(.3)) { const b = pick(firsts); if (b!==a){ p.anchors.push(b.id); links.push(tie(b.id,p.id)); } }
  seconds.push(p); nodes.push(p);
}
// Mentioned: people who exist only as context about someone else.
const SAID = ['my cofounder','my old boss','my sister','a friend from {school}','my partner at {company}','the recruiter I rate','my college roommate'];
const NOTED = ['her husband, runs a bakery','his cofounder, the technical one','the investor she keeps mentioning','brother, lives in {city}','their best hire this year','college roommate, now at {company}'];
for (let i=0;i<10;i++){
  const p = person(3); p.ring=3; const a = i<6 ? pick(firsts) : pick(seconds); if (chance(.5)) p.company=a.company;
  const h = R(); const fill = (t: string) => t.replace('{school}',a.school).replace('{company}',p.company).replace('{city}',p.city);
  p.via = h<.4 ? {id:a.id,how:'note',q:fill(pick(NOTED))} : h<.7 ? {id:a.id,how:'intro',last:rdate()} : {id:a.id,how:'said',q:fill(pick(SAID))};
  p.sources = p.via.how==='note' ? ['Your notes'] : p.via.how==='intro' ? ['Gmail'] : ['Conversation'];
  links.push(tie(a.id,p.id)); nodes.push(p);
}
const seenL = new Set<string>(); for (let i=links.length-1;i>=0;i--){ const k=lkey(sid(links[i].source),sid(links[i].target)); if (seenL.has(k)) links.splice(i,1); else seenL.add(k); }
}

/** Give the people you know first-hand a few mail threads, so their pages have something to say. */
export function addSampleThreads(){
const SUBJ = ['Re: intro to the {c} team','Coffee next week?','{t} meetup follow-up','Quick question on {t}','Thanks for the intro','Board deck feedback','Dinner in {city}','Re: {c} partnership','Catching up','Can you take a look at this?'];
const SNIP = ['Great seeing you last week. I have been thinking about what you said regarding ','Loop me in whenever you are ready. Happy to make time for ','Following up on our chat about ','Sharing the notes from the call. Main takeaway: we should move faster on ','Quick one: do you know anyone good in ','Let me know if Thursday works. I would love to talk more about '];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov'];
firsts.forEach(p=>{
  const chans = p.sources.filter(s=>['Gmail','Outlook','Instagram','LinkedIn'].includes(s)); if (!chans.length) chans.push('iMessage');
  const n = 2 + Math.floor(R()*3); p.threads=[];
  for (let i=0;i<n;i++){
    const m = 10 - Math.floor(R()*10*(i+1)/n); const t = pick(p.tags);
    p.threads.push({ ch: pick(chans), subject: pick(SUBJ).replace('{c}',p.company).replace('{t}',t).replace('{city}',p.city), date: `${MONTHS[Math.max(0,m)]} ${1+Math.floor(R()*27)}`, snippet: pick(SNIP) + t + '.' });
  }
  p.emailCount = 4 + Math.floor(R()*50); p.lastContact = p.threads[0].date;
});
}
