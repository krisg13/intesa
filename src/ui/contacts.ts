// Bringing people in: a few from the phone's picker, everyone in the phone's contacts at once, a file from
// LinkedIn, a Mac or Google, or the people you write to in Gmail (ui/mail.ts). Whatever the source, you see the list before anything is added, and nobody is added twice.
import { cloud } from '@/data/cloud';
import { tidyCity } from '@/data/places';
import { saveStore, store } from '@/data/store';
import { fromFile, nameKey, type Incoming } from '@/lib/importers';
import { R } from '@/lib/random';
import { isZip, unzipOne } from '@/lib/unzip';
import { fitK, flyTo } from '@/graph/interact';
import { YOU, nodes, personRecord } from '@/model';
import { ContactPicker, browserContacts, canPickContacts } from '@/native';
import { view } from '@/state';
import type { Field, Person } from '@/types';
import { el, esc, page, panel, panelBody, q, results, scrimR, syncEmpty } from '@/ui/dom';
import { createPerson, graphChanged, setFocus } from '@/ui/edit';
import { initial } from '@/ui/list';
import { mailSheet } from '@/ui/mail';
import { select, setSug } from '@/ui/select';

const whereOf = (c: Incoming) => tidyCity([c.city, c.state].filter(Boolean).join(', '));
/** What a card could put into the blanks of someone already on the map. It never replaces what is there. */
function blanks(p: Person, c: Incoming): Partial<Record<Field, string>> {
  const next: Partial<Record<Field, string>> = {}, city = whereOf(c), email = (c.email || '').trim();
  if (!p.company && c.company) next.company = c.company; if (!p.title && c.title) next.title = c.title;
  if (!p.phone && c.phone) next.phone = c.phone; if (!p.linkedin && c.linkedin) next.linkedin = c.linkedin; if (!p.city && city) next.city = city;
  if (email && ![p.workEmail, p.personalEmail].some(e => (e || '').toLowerCase() === email.toLowerCase())) { if (!p.personalEmail) next.personalEmail = email; else if (!p.workEmail) next.workEmail = email; }
  return next;
}
const people = () => new Map(nodes.filter(n => n !== YOU).map(n => [nameKey(n.name), n]));

/**
 * Add everyone given who is not on the map, fill the blanks of those who are, and save the lot in a few large writes.
 * Resolves with what happened; `failed` counts people the account could not save.
 */
export async function addMany(items: Incoming[], source: string, progress?: (done: number, total: number) => void) {
  const have = people(), fresh: Person[] = [], isFresh = new Set<Person>(), changed = new Set<Person>(); let last: Person | null = null;
  for (const c of items) {
    const key = nameKey(c.name || ''); if (!key) continue; const p = have.get(key);
    if (p) { last = p; const next = blanks(p, c); if (!Object.keys(next).length) continue;
      Object.assign(p, next); if (!p.sources.includes(source)) p.sources = [...p.sources, source]; store.people[p.id] = personRecord(p); if (!isFresh.has(p)) changed.add(p); continue; }
    const made = createPerson({ name: c.name.trim(), email: c.email || '', phone: c.phone || '', company: c.company || '', title: c.title || '', city: whereOf(c), linkedin: c.linkedin || '', sources: [source] }, true);
    have.set(key, made); fresh.push(made); isFresh.add(made); last = made;
  }
  // a crowd arriving at once starts spread out around you, not stacked on one point
  if (fresh.length > 12) { const reach = 60 + Math.sqrt(fresh.length) * 16; fresh.forEach(p => { const a = R() * Math.PI * 2, r = 50 + R() * reach; p.x = (YOU.x || 0) + Math.cos(a) * r; p.y = (YOU.y || 0) + Math.sin(a) * r; }); }
  if (fresh.length || changed.size) { saveStore(); graphChanged(); }
  const failed = await cloud.savePeople(fresh, [...changed], progress);
  return { added: fresh.length, filled: changed.size, failed, last };
}

/** The few people ticked in the phone's own picker: they were just chosen, so they go straight in. */
async function pick() {
  try {
    const items: Incoming[] = ContactPicker ? ((await ContactPicker.pick()).items || []).map(c => ({ ...c, name: c.name || '' }))
      : (await browserContacts!.select(['name', 'email', 'tel'], { multiple: true })).map(c => ({ name: ((c.name && c.name[0]) || '').trim(), email: (c.email && c.email[0]) || '', phone: (c.tel && c.tel[0]) || '' }));
    if (!items.length) return;
    const r = await addMany(items, 'Phone contacts'); finished(r, r.last);
  } catch (e) { note('Could not read your contacts.'); }
}
async function everyone() {
  note('Reading your contacts…');
  try {
    const r = await ContactPicker!.all();
    if (r.denied) { note('Intesa is not allowed to read your contacts. Turn it on in Settings, Apps, Intesa, Contacts; or choose people instead.'); return; }
    review((r.items || []).map(c => ({ ...c, name: c.name || '' })), 'Phone contacts');
  } catch (e) {
    note(/implement/i.test(String((e as Error)?.message || e)) ? 'This needs the newer build of the app, which arrives the next time the phone is plugged in. Until then, choose people, or bring in a file.' : 'Could not read your contacts.');
  }
}
async function file(f: File) {
  note(`Reading ${f.name}…`);
  try {
    let bytes: Uint8Array | null = new Uint8Array(await f.arrayBuffer());
    if (isZip(bytes)) { const zip: Uint8Array = bytes; bytes = await unzipOne(zip, n => /(^|\/)connections\.csv$/i.test(n)) || await unzipOne(zip, n => /\.(vcf|csv)$/i.test(n)); }
    const text = bytes ? new TextDecoder().decode(bytes) : '', items = fromFile(text);
    if (!items.length) { note('Nobody could be read from that file. It should be LinkedIn’s Connections file (.zip or .csv), contact cards (.vcf), or a contacts spreadsheet with a name column.'); return; }
    review(items, /BEGIN:VCARD/i.test(text) ? 'Contact cards' : items.some(c => c.linkedin) ? 'LinkedIn' : 'Imported file');
  } catch (e) { note('That file could not be read.'); }
}

const FROM: Record<string, string> = { 'Phone contacts': 'this phone’s contacts', LinkedIn: 'LinkedIn', 'Contact cards': 'the contact cards' };
const note = (msg: string) => { const m = panelBody.querySelector<HTMLElement>('#impMsg'); if (m) { m.hidden = !msg; m.textContent = msg; } };
const close = () => { setFocus(false); select(null); };

/** The import page: where people can come from. */
export function importSheet() {
  select(null); setSug(null); results.hidden = true; q.blur(); view.editing = null; view.draft = null; setFocus(true);
  panel.hidden = false; scrimR.classList.add('on'); syncEmpty(); page.scrollTop = 0;
  const way = (id: string, name: string, about: string) => `<button type="button" class="pl" id="${id}"><span class="n">${name}</span><span class="m">${about}</span></button>`;
  panelBody.innerHTML = `<form class="edit" autocomplete="off"><h2>Bring people in</h2>
    <p class="note">Each person is tied to you and keeps what their card says: company, title, city, email, phone. You see the list before anything is added. Someone already on your map is never added twice; their blanks are filled in.</p>
    <div class="plist ways">
      ${ContactPicker ? way('impAll', 'Everyone in this phone’s contacts', 'All of them at once. Leave out whoever you like.') : ''}
      ${canPickContacts ? way('impPick', 'Choose from contacts', 'Tick the few you want.') : ''}
      ${cloud.on ? way('impMail', 'Gmail', 'The people you write to, with how often and how lately. Never what you wrote.') : ''}
      <label class="pl" id="impFile" for="impInput"><span class="n">A file</span><span class="m">LinkedIn connections, or contact cards from a Mac, iCloud or Google.</span></label>
    </div>
    <input type="file" id="impInput" class="filepick" tabindex="-1" accept=".zip,.csv,.vcf,application/zip,text/csv,text/vcard,text/x-vcard,text/comma-separated-values">
    <p class="note" id="impMsg" hidden></p>
    <section><h3>Where the files come from</h3>
      <p class="note"><b>LinkedIn.</b> Settings, then Data privacy, then Get a copy of your data; tick Connections. LinkedIn emails a link, usually within minutes. Choose the .zip it gives you, as it is.</p>
      <p class="note"><b>A Mac.</b> In Contacts, select everyone, then File, Export, Export vCard.</p>
      <p class="note"><b>Google.</b> At contacts.google.com choose Export, as vCard or Google CSV.</p>
    </section>
    <div class="acts"><button type="button" class="act" id="impCancel">Not now</button></div></form>`;
  const input = panelBody.querySelector<HTMLInputElement>('#impInput')!;
  panelBody.querySelector('#impAll')?.addEventListener('click', everyone);
  panelBody.querySelector('#impPick')?.addEventListener('click', pick);
  panelBody.querySelector('#impMail')?.addEventListener('click', () => mailSheet(importSheet));
  // "A file" is a label for the file field, so the phone opens its own picker; a scripted click on a hidden field is ignored inside the app
  input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) file(f); });
  panelBody.querySelector('#impCancel')!.addEventListener('click', close);
}

/** The list before it goes in: everyone new, and everyone whose blanks would be filled. A tap leaves a name out. */
function review(found: Incoming[], source: string) {
  const have = people(), seen = new Map<string, Incoming>(); let same = 0;
  for (const c of found) { const key = nameKey(c.name || ''); if (!key) continue; const first = seen.get(key);
    if (first) { for (const k of Object.keys(c) as (keyof Incoming)[]) if (!first[k] && c[k]) first[k] = c[k]!; } else seen.set(key, { ...c, name: c.name.trim() }); }
  const rows: { c: Incoming; old: boolean; out: boolean }[] = [];
  for (const [key, c] of seen) { const p = have.get(key); if (p && !Object.keys(blanks(p, c)).length) { same++; continue; } rows.push({ c, old: !!p, out: false }); }
  rows.sort((a, b) => a.c.name.localeCompare(b.c.name));
  const fresh = rows.filter(r => !r.old).length, old = rows.length - fresh;
  if (!rows.length) { importSheet(); note(seen.size ? `All ${seen.size} are on your map already, with nothing new to add.` : 'Nobody could be read from that.'); return; }
  let letter = '';
  const list = rows.map((r, i) => { const L = initial(r.c.name), head = L !== letter ? `<h4>${L}</h4>` : ''; letter = L;
    const sub = [[r.c.title, r.c.company].filter(Boolean).join(' at '), whereOf(r.c)].filter(Boolean).join(', ');
    return `${head}<button type="button" class="pl" data-i="${i}"><span class="n">${esc(r.c.name)}</span><span class="ring">${r.old ? 'on your map' : ''}</span>${sub ? `<span class="m">${esc(sub)}</span>` : ''}</button>`; }).join('');
  panelBody.innerHTML = `<form class="edit" autocomplete="off"><h2>${rows.length} ${rows.length === 1 ? 'person' : 'people'}</h2>
    <p class="note">From ${esc(FROM[source] || 'the file')}. ${fresh} ${fresh === 1 ? 'is' : 'are'} new${old ? `; ${old} ${old === 1 ? 'is' : 'are'} on your map and would have blanks filled in` : ''}${same ? `. ${same} more ${same === 1 ? 'is' : 'are'} on your map with nothing to add` : ''}. Tap a name to leave it out.</p>
    <div class="acts top"><button type="submit" class="act save" id="impGo"></button><button type="button" class="act" id="impFlip"></button><button type="button" class="act" id="impBack">Back</button></div>
    <p class="note" id="impMsg" hidden></p>
    <div class="plist picks">${list}</div></form>`;
  page.scrollTop = 0;
  const f = panelBody.querySelector<HTMLFormElement>('form')!, go = f.querySelector<HTMLButtonElement>('#impGo')!, flip = f.querySelector<HTMLElement>('#impFlip')!;
  const count = () => { const n = rows.filter(r => !r.out).length; go.textContent = n ? `Add ${n}` : 'Add none'; go.disabled = !n; flip.textContent = n ? 'Leave everyone out' : 'Include everyone'; };
  count();
  f.querySelector('.picks')!.addEventListener('click', ev => { const b = (ev.target as Element).closest<HTMLElement>('.pl'); if (!b) return; const r = rows[+b.dataset.i!]; r.out = !r.out; b.classList.toggle('out', r.out); count(); });
  flip.addEventListener('click', () => { const out = rows.some(r => !r.out); rows.forEach(r => { r.out = out; }); f.querySelectorAll('.picks .pl').forEach(b => b.classList.toggle('out', out)); count(); });
  f.querySelector('#impBack')!.addEventListener('click', importSheet);
  let busy = false;
  f.addEventListener('submit', async ev => { ev.preventDefault(); if (busy) return; const chosen = rows.filter(r => !r.out).map(r => r.c); if (!chosen.length) return;
    busy = true; go.disabled = true; note(cloud.on ? `Saving ${chosen.length}…` : 'Adding…');
    const r = await addMany(chosen, source, (done, total) => note(`Saving ${Math.min(done, total)} of ${total}…`));
    finished(r, null); });
}

function finished(r: { added: number; filled: number; failed: number }, open: Person | null) {
  if (open && r.added + r.filled <= 1 && !r.failed) { select(open); return; }
  // a crowd takes a moment to spread out; once it has, step back far enough to see all of it
  if (r.added > 12) setTimeout(() => { if (view.mode === 'web' && !view.selected) flyTo(0, 0, fitK()); }, 3000);
  const parts = [r.added ? `${r.added} ${r.added === 1 ? 'person' : 'people'} added` : '', r.filled ? `${r.filled} already on your map filled in` : ''].filter(Boolean);
  panel.hidden = false; setFocus(true); page.scrollTop = 0;
  panelBody.innerHTML = `<form class="edit" autocomplete="off"><h2>${parts.length ? esc(parts[0]) : 'Nothing new'}</h2>
    <p class="note">${parts.length > 1 ? esc(parts[1]) + '. ' : ''}${parts.length ? 'They are on the map now, and A to Z under People.' : 'Everyone chosen was on your map already.'}</p>
    ${r.failed ? `<p class="note warn">${r.failed} could not be saved to your account, so they will not stay. Check your connection and bring the same people in again; nobody is added twice.</p>` : ''}
    <div class="acts top"><button type="button" class="act save" id="impDone">Done</button><button type="button" class="act" id="impMore">Bring in more</button></div></form>`;
  panelBody.querySelector('#impDone')!.addEventListener('click', close);
  panelBody.querySelector('#impMore')!.addEventListener('click', importSheet);
}

export function initContacts() {
  el('importBtn').addEventListener('click', importSheet);
}
