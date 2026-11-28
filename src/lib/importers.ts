// Reading people out of the files other places hand you: LinkedIn's connections list, a spreadsheet of contacts
// from Google or Outlook, and contact cards (.vcf) exported from a phone or a Mac. Pure: text in, people out.

export interface Incoming { name: string; email?: string; phone?: string; company?: string; title?: string; city?: string; state?: string; linkedin?: string }

/** Rows of a comma-separated file. Quoted cells may hold commas, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// What each column is called by LinkedIn, Google Contacts (old and new exports) and Outlook.
const COLUMNS: [keyof Incoming | 'first' | 'last', RegExp][] = [
  ['first', /^(first|given) name$/], ['last', /^(last|family) name$|^surname$/], ['name', /^(name|full name|display name)$/],
  ['company', /^(company|organization|organization name|organization 1 - name)$/], ['title', /^(position|job title|title|organization title|organization 1 - title)$/],
  ['email', /^(e-?mail|e-?mail address|e-mail 1 - value)$/], ['phone', /^(phone|phone number|mobile phone|primary phone|phone 1 - value)$/],
  ['linkedin', /^(url|linkedin|profile url)$/], ['city', /^(city|home city|business city|address 1 - city)$/], ['state', /^(state|home state|business state|address 1 - region)$/] ];

/** People from a spreadsheet export. The heading row is found by its name columns, so notes above it (LinkedIn adds some) are skipped. */
export function fromCsv(text: string): Incoming[] {
  const rows = parseCsv(text); let at = -1; const col: Record<string, number> = {};
  for (let r = 0; r < Math.min(rows.length, 12) && at < 0; r++) {
    const found: Record<string, number> = {};
    rows[r].forEach((h, i) => { const k = h.trim().toLowerCase(); const m = COLUMNS.find(([, re]) => re.test(k)); if (m && !(m[0] in found)) found[m[0]] = i; });
    if ('name' in found || ('first' in found && 'last' in found)) { at = r; Object.assign(col, found); }
  }
  if (at < 0) return [];
  const out: Incoming[] = [];
  for (const row of rows.slice(at + 1)) {
    const get = (k: string) => (k in col ? (row[col[k]] || '').trim() : '');
    const name = (get('name') || [get('first'), get('last')].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim(); if (!name) continue;
    const url = get('linkedin');
    out.push({ name, email: get('email').split(/\s*:::\s*/)[0], phone: get('phone').split(/\s*:::\s*/)[0], company: get('company'), title: get('title'), city: get('city'), state: get('state'), linkedin: /linkedin\.com/i.test(url) ? url : '' });
  }
  return out;
}

const unescape = (v: string) => v.replace(/\\([,;:\\nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? ' ' : c)).trim();
/** Split a card value on the semicolons that are not escaped. */
const parts = (v: string) => v.split(/(?<!\\);/).map(unescape);
function quotedPrintable(v: string) {
  const bytes: number[] = [];
  for (let i = 0; i < v.length; i++) { if (v[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(v.slice(i + 1, i + 3))) { bytes.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(v.charCodeAt(i) & 255); }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** People from contact cards. Cards for a company rather than a person are left out. */
export function fromVcards(text: string): Incoming[] {
  const flat = text.replace(/=\r?\n(?=[^\r\n]*)/g, m => (/QUOTED-PRINTABLE/i.test(text) ? '' : m)).replace(/\r?\n[ \t]/g, '');
  const out: Incoming[] = [];
  for (const card of flat.split(/BEGIN:VCARD/i).slice(1)) {
    let fn = '', n = '', company = '', title = '', email = '', phone = '', linkedin = '', isCompany = false;
    let home: string[] | null = null, other: string[] | null = null;
    for (const line of card.split(/\r?\n/)) {
      const cut = line.indexOf(':'); if (cut < 0) continue;
      const head = line.slice(0, cut).replace(/^[^.;:]+\./, ''); const [key, ...params] = head.split(';'); const k = key.toUpperCase();
      if (k === 'PHOTO' || k === 'END') continue;
      const P = params.join(';').toUpperCase(); let v = line.slice(cut + 1); if (P.includes('QUOTED-PRINTABLE')) v = quotedPrintable(v);
      if (k === 'FN') fn = unescape(v);
      else if (k === 'N') { const [family, given] = parts(v); n = [given, family].filter(Boolean).join(' '); }
      else if (k === 'ORG') company = parts(v)[0] || '';
      else if (k === 'TITLE') title = unescape(v);
      else if (k === 'EMAIL') { if (!email || P.includes('PREF')) email = unescape(v); }
      else if (k === 'TEL') { if (!phone || P.includes('PREF')) phone = unescape(v); }
      else if (k === 'ADR') { const a = parts(v); if (a[3]) { if (P.includes('HOME') && !home) home = a; else if (!other) other = a; } }
      else if (k === 'URL' || k === 'X-SOCIALPROFILE') { const u = unescape(v); if (!linkedin && /linkedin\.com/i.test(u)) linkedin = u; }
      else if (k === 'X-ABSHOWAS') isCompany = /COMPANY/i.test(v);
    }
    const name = (fn || n).replace(/\s+/g, ' ').trim(); if (!name || isCompany || (!n && name === company)) continue;
    const a = home || other;
    out.push({ name, email, phone, company, title, city: a ? a[3] : '', state: a ? a[4] || '' : '', linkedin });
  }
  return out;
}

/** People from the text of any file this app can read: contact cards if it holds any, otherwise a spreadsheet. */
export const fromFile = (text: string): Incoming[] => (/BEGIN:VCARD/i.test(text) ? fromVcards(text) : fromCsv(text));

/** The key two spellings of one person share. */
export const nameKey = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
