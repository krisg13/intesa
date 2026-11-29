// Bringing people in from Gmail: the people you have written to, how often, and how lately. Intesa is shown the To,
// Cc and date of messages you sent, never their text. Connecting happens on Google's own page, in the browser; the
// connection is kept by the gmail function. You see the list before anyone is added, as with every other source.
import type { Correspondent, MailFound, MailStatus } from '../../supabase/functions/_shared/mail';
import { isPersonal } from '../../supabase/functions/_shared/mail';
import { cloud } from '@/data/cloud';
import { mailDay } from '@/data/rows';
import { fitK, flyTo } from '@/graph/interact';
import { nameKey } from '@/lib/importers';
import { R } from '@/lib/random';
import { YOU, links, lkey, nodes, sid, tie } from '@/model';
import { view } from '@/state';
import type { Person } from '@/types';
import { esc, page, panel, panelBody } from '@/ui/dom';
import { createPerson, graphChanged, setFocus } from '@/ui/edit';
import { select } from '@/ui/select';

/** Goes up whenever the page moves on, so an answer that arrives late, or a check still ticking, is dropped. */
let step = 0, watch = 0;
/** Where "Back" leads: the page of ways to bring people in. Set by whoever opens this one. */
let back: () => void = () => {};

const WHY: Record<string, string> = {
  offline: 'Could not reach Intesa’s server. Check your connection.', slow: 'That took too long. Try again, or read fewer messages.', signed_out: 'Sign in first.',
  not_ready: 'Gmail has not been set up for this copy of Intesa yet.', google: 'Google did not answer as expected. Try again in a minute.', failed: 'Something went wrong. Try again.' };
const show = (html: string) => { panel.hidden = false; setFocus(true); page.scrollTop = 0; panelBody.innerHTML = `<form class="edit" autocomplete="off">${html}</form>`; const f = panelBody.querySelector<HTMLFormElement>('form')!; f.addEventListener('submit', ev => ev.preventDefault()); return f; };
const on = (f: HTMLElement, id: string, fn: () => void) => f.querySelector('#' + id)?.addEventListener('click', fn);
const leave = () => { step++; clearInterval(watch); };
const close = () => { leave(); setFocus(false); select(null); };

/** Open the Gmail page: connect if there is no mailbox yet, otherwise choose how far back to read. */
export async function mailSheet(onBack: () => void) {
  back = () => { leave(); onBack(); }; leave(); const mine = step;
  const f = show(`<h2>Gmail</h2><p class="note status live">Checking…</p><div class="acts"><button type="button" class="act" id="mailBack">Back</button></div>`); on(f, 'mailBack', back);
  const r = await cloud.mailStatus(); if (mine !== step) return;
  if (!r.status) return sorry(WHY[r.error || ''] || WHY.failed);
  if (!r.status.ready) return sorry(WHY.not_ready);
  if (r.status.connected) choose(r.status); else connect(r.status);
}
function sorry(why: string) {
  const f = show(`<h2>Gmail</h2><p class="note warn">${esc(why)}</p><div class="acts"><button type="button" class="act save" id="mailAgain">Try again</button><button type="button" class="act" id="mailBack">Back</button></div>`);
  on(f, 'mailAgain', () => mailSheet(back)); on(f, 'mailBack', back);
}

/** Not connected: say what will be seen, and send the person to Google. The page notices by itself when they come back. */
function connect(s: MailStatus, lapsed = false) {
  const mine = step;
  const f = show(`<h2>Gmail</h2>
    ${lapsed ? `<p class="note warn">Google’s permission has run out, so Gmail needs connecting again.</p>` : ''}
    <p class="note">Intesa can find the people you write to and put them on your map, with how often you have written and how lately. It is shown who each message you sent was to and when. It is never shown what a message says, and it reads nothing you received.</p>
    <p class="note">Connecting opens Google in your browser. Sign in, allow it, then come back here.</p>
    <div class="acts"><a class="act save" id="mailGo" href="${esc(s.url)}" target="_blank" rel="noopener">Connect Gmail</a><button type="button" class="act" id="mailBack">Back</button></div>
    <p class="note status" id="mailWait" hidden></p>`);
  on(f, 'mailBack', back);
  const check = async () => { if (mine !== step || document.visibilityState !== 'visible') return; const r = await cloud.mailStatus(); if (mine === step && r.status?.connected) { leave(); choose(r.status); } };
  on(f, 'mailGo', () => { const w = f.querySelector<HTMLElement>('#mailWait')!; w.hidden = false; w.classList.add('live'); w.textContent = 'Waiting for you to finish with Google…'; });
  clearInterval(watch); watch = window.setInterval(check, 3000);
}

/** Connected: how many of the messages you sent should be read. */
function choose(s: MailStatus) {
  const way = (n: number, about: string) => `<button type="button" class="pl" data-n="${n}"><span class="n">The last ${n.toLocaleString('en-US')} messages you sent</span><span class="m">${about}</span></button>`;
  const f = show(`<h2>Gmail</h2>
    <p class="note">Connected to ${esc(s.email || 'your mailbox')}${s.lastRead ? `, last read ${esc(mailDay(s.lastRead.slice(0, 10)))}` : ''}. Intesa looks at who you wrote to and when, never at what you wrote. You see the list before anyone is added.</p>
    <div class="plist ways">${way(100, 'The people you are in touch with now. A few seconds.')}${way(500, 'A fuller picture. Under a minute.')}${way(1000, 'As far back as it goes in one reading. A minute or two.')}</div>
    <p class="note" id="mailMsg" hidden></p>
    <div class="acts"><button type="button" class="act" id="mailBack">Back</button><button type="button" class="act rm" id="mailOff">Disconnect Gmail</button></div>`);
  on(f, 'mailBack', back);
  f.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.addEventListener('click', () => read(+b.dataset.n!)));
  const off = f.querySelector<HTMLElement>('#mailOff')!;
  off.addEventListener('click', async () => { if (!off.classList.contains('armed')) { off.classList.add('armed'); off.textContent = 'Tap again to disconnect'; return; }
    const mine = ++step; off.textContent = 'Disconnecting…'; const r = await cloud.mailStatus(true); if (mine !== step) return;
    if (r.status && !r.status.connected) connect(r.status); else sorry(WHY[r.error || ''] || WHY.failed); });
}

async function read(count: number) {
  const mine = ++step;
  show(`<h2>Gmail</h2><p class="note status live">Reading the last ${count.toLocaleString('en-US')} messages you sent…</p><p class="note">Only who they were to, and when.</p>`);
  const r = await cloud.mailRead(count); if (mine !== step) return;
  if (r.error === 'expired' || r.error === 'not_connected') { const s = await cloud.mailStatus(); if (mine !== step) return; return s.status ? connect(s.status, r.error === 'expired') : sorry(WHY[s.error || ''] || WHY.failed); }
  if (!r.found) return sorry(WHY[r.error || ''] || WHY.failed);
  review(r.found);
}

const mailOf = (p: Person) => [p.workEmail, p.personalEmail].map(e => (e || '').toLowerCase()).filter(Boolean);
/** What their mail would change on someone already on the map: a higher count, a later date, an address they did not have. */
function news(p: Person, c: Correspondent) { return c.n > (p.emailCount || 0) || (!!c.last && c.last > (p.lastOn || '')) || !mailOf(p).includes(c.email); }
const mails = (c: Correspondent) => `${c.n} ${c.n === 1 ? 'email' : 'emails'}${c.last ? `, last ${mailDay(c.last)}` : ''}`;

/** The list before it goes in, most written-to first. People already on the map are found by their address, or by a name that was given in full. */
function review(found: MailFound) {
  leave();
  const byMail = new Map<string, Person>(), byName = new Map<string, Person>();
  for (const n of nodes) if (n !== YOU) { for (const e of mailOf(n)) byMail.set(e, n); byName.set(nameKey(n.name), n); }
  const rows: { c: Correspondent; p: Person | null; out: boolean }[] = []; let same = 0;
  for (const c of found.people) {
    const p = byMail.get(c.email) || (c.sure && / /.test(c.name) ? byName.get(nameKey(c.name)) : null) || null;
    if (p && !news(p, c)) { same++; continue; }
    rows.push({ c, p, out: !p && !c.sure });
  }
  if (!rows.length) {
    const f = show(`<h2>Nothing new</h2><p class="note">${found.read ? `The last ${found.read.toLocaleString('en-US')} messages you sent ${same ? `went to ${same} ${same === 1 ? 'person' : 'people'} already on your map, and nothing about them has changed` : 'were not to anyone Intesa could make out'}.` : 'There are no sent messages in that mailbox.'}</p>
      <div class="acts"><button type="button" class="act save" id="mailDone">Done</button><button type="button" class="act" id="mailBack">Back</button></div>`);
    on(f, 'mailDone', close); on(f, 'mailBack', () => mailSheet(back)); return;
  }
  const fresh = rows.filter(r => !r.p).length, old = rows.length - fresh, unsure = rows.filter(r => r.out).length;
  const list = rows.map((r, i) => `<button type="button" class="pl${r.out ? ' out' : ''}" data-i="${i}"><span class="n">${esc(r.c.name)}</span><span class="ring">${r.p ? 'on your map' : ''}</span><span class="m">${esc(r.c.email)} · ${esc(mails(r.c))}</span></button>`).join('');
  const f = show(`<h2>${rows.length} ${rows.length === 1 ? 'person' : 'people'}</h2>
    <p class="note">From the last ${found.read.toLocaleString('en-US')} messages you sent${found.me ? ` from ${esc(found.me)}` : ''}, most written-to first. ${fresh} ${fresh === 1 ? 'is' : 'are'} new${old ? `; ${old} ${old === 1 ? 'is' : 'are'} on your map and would gain what your mail shows` : ''}${same ? `. ${same} more ${same === 1 ? 'is' : 'are'} on your map with nothing to add` : ''}.${unsure ? ` ${unsure} came with an address and no name, and ${unsure === 1 ? 'is' : 'are'} left out unless you tap ${unsure === 1 ? 'it' : 'them'}.` : ''} Tap a name to leave it out, or put it back.</p>
    <div class="acts top"><button type="submit" class="act save" id="mailAdd"></button><button type="button" class="act" id="mailFlip"></button><button type="button" class="act" id="mailBack">Back</button></div>
    <p class="note" id="mailMsg" hidden></p>
    <div class="plist picks">${list}</div>`);
  const go = f.querySelector<HTMLButtonElement>('#mailAdd')!, flip = f.querySelector<HTMLElement>('#mailFlip')!, msg = f.querySelector<HTMLElement>('#mailMsg')!;
  const count = () => { const n = rows.filter(r => !r.out).length; go.textContent = n ? `Add ${n}` : 'Add none'; go.disabled = !n; flip.textContent = n ? 'Leave everyone out' : 'Include everyone'; };
  count();
  f.querySelector('.picks')!.addEventListener('click', ev => { const b = (ev.target as Element).closest<HTMLElement>('.pl'); if (!b) return; const r = rows[+b.dataset.i!]; r.out = !r.out; b.classList.toggle('out', r.out); count(); });
  flip.addEventListener('click', () => { const out = rows.some(r => !r.out); rows.forEach(r => { r.out = out; }); f.querySelectorAll('.picks .pl').forEach(b => b.classList.toggle('out', out)); count(); });
  on(f, 'mailBack', () => mailSheet(back));
  let busy = false;
  f.addEventListener('submit', async () => { if (busy) return; const chosen = rows.filter(r => !r.out); if (!chosen.length) return;
    busy = true; go.disabled = true; msg.hidden = false; msg.textContent = `Saving ${chosen.length}…`;
    finished(await add(chosen, found.pairs, (done, total) => { msg.textContent = `Saving ${Math.min(done, total)} of ${total}…`; })); });
}

/**
 * Put the chosen people on the map, give those already there what their mail shows, and tie together people who
 * were written to in the same message more than once.
 */
async function add(chosen: { c: Correspondent; p: Person | null }[], pairs: [string, string, number][], progress: (done: number, total: number) => void) {
  const fresh: Person[] = [], changed: Person[] = [], who = new Map<string, Person>();
  for (const { c, p: had } of chosen) {
    let p = had;
    if (p) { if (!mailOf(p).includes(c.email)) { if (isPersonal(c.email) ? !p.personalEmail : !!p.workEmail && !p.personalEmail) p.personalEmail = c.email; else if (!p.workEmail) p.workEmail = c.email; }
      if (!p.sources.includes('Gmail')) p.sources = [...p.sources, 'Gmail']; changed.push(p); }
    else { p = createPerson({ name: c.name, city: '', sources: ['Gmail'], ...(isPersonal(c.email) ? { email: c.email } : { workEmail: c.email }) }, true); fresh.push(p); }
    p.emailCount = Math.max(p.emailCount || 0, c.n); if (c.last && c.last > (p.lastOn || '')) { p.lastOn = c.last; p.lastContact = mailDay(c.last); }
    who.set(c.email, p);
  }
  // everyone on the map with an address can be one end of a tie, not only the people just chosen
  for (const n of nodes) if (n !== YOU) for (const e of mailOf(n)) if (!who.has(e)) who.set(e, n);
  const have = new Set(links.map(l => lkey(sid(l.source), sid(l.target)))), ties: [string, string][] = [];
  for (const [a, b, n] of pairs) { const x = who.get(a), y = who.get(b); if (n < 2 || !x || !y || x === y || have.has(lkey(x.id, y.id))) continue; have.add(lkey(x.id, y.id)); links.push(tie(x.id, y.id)); ties.push([x.id, y.id]); }
  if (fresh.length > 12) { const reach = 60 + Math.sqrt(fresh.length) * 16; fresh.forEach(p => { const a = R() * Math.PI * 2, r = 50 + R() * reach; p.x = (YOU.x || 0) + Math.cos(a) * r; p.y = (YOU.y || 0) + Math.sin(a) * r; }); }
  graphChanged();
  const failed = await cloud.savePeople(fresh, changed, progress) + await cloud.saveTies(ties);
  return { added: fresh.length, updated: changed.length, ties: ties.length, failed, one: fresh.length + changed.length === 1 ? (fresh[0] || changed[0]) : null };
}

function finished(r: { added: number; updated: number; ties: number; failed: number; one: Person | null }) {
  if (r.one && !r.failed) { leave(); select(r.one); return; }
  if (r.added > 12) setTimeout(() => { if (view.mode === 'web' && !view.selected) flyTo(0, 0, fitK()); }, 3000);
  const parts = [r.added ? `${r.added} ${r.added === 1 ? 'person' : 'people'} added` : '', r.updated ? `${r.updated} already on your map now ${r.updated === 1 ? 'shows' : 'show'} how often you write` : '', r.ties ? `${r.ties} ${r.ties === 1 ? 'tie' : 'ties'} drawn between people you wrote to together` : ''].filter(Boolean);
  const f = show(`<h2>${esc(parts[0] || 'Nothing new')}</h2>
    <p class="note">${parts.slice(1).map(p => esc(p[0].toUpperCase() + p.slice(1)) + '. ').join('')}They are on the map now, and A to Z under People.</p>
    ${r.failed ? `<p class="note warn">${r.failed} could not be saved to your account, so they will not stay. Check your connection and read Gmail again; nobody is added twice.</p>` : ''}
    <div class="acts top"><button type="button" class="act save" id="mailDone">Done</button><button type="button" class="act" id="mailMore">Bring in more</button></div>`);
  on(f, 'mailDone', close); on(f, 'mailMore', back);
}
