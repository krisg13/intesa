// Reading who you write to out of mail headers. Only To, Cc and the date are ever looked at: who, and when, never
// what was said. Pure: no network, no database, so all of it is unit-tested. Shared by the gmail function and the app.

export interface Address { name: string; email: string }
/** Someone you have written to. `sure` is false when all there is to go on is an address with no name beside it. */
export interface Correspondent { email: string; name: string; n: number; last: string; sure: boolean }
/** What a reading of the mailbox found. `pairs` are two people who were on the same message, and how many times. */
export interface MailFound { people: Correspondent[]; pairs: [string, string, number][]; read: number; me: string }
/** What the app is told about the connection. `url` is where to send the person to connect, when they are not. */
export interface MailStatus { ready: boolean; connected: boolean; email: string; lastRead: string | null; url: string }
/** One sent message, reduced to what matters here. `at` is milliseconds since 1970. */
export interface Sent { to: string; cc: string; at: number }

// "=?UTF-8?B?…?=" and "=?UTF-8?Q?…?=": how a header carries a name with letters outside ASCII.
function decodeWords(s: string): string {
  return s.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=(\s+(?==\?))?/g, (all, charset: string, kind: string, body: string) => {
    try {
      const bytes = /b/i.test(kind) ? Uint8Array.from(atob(body), c => c.charCodeAt(0))
        : Uint8Array.from(body.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), c => c.charCodeAt(0));
      return new TextDecoder(charset.toLowerCase()).decode(bytes);
    } catch { return all; }
  });
}
const tidyName = (raw: string): string => {
  let n = decodeWords(raw).replace(/\\(.)/g, '$1').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
  const m = /^([^,]+),\s*([^,]+)$/.exec(n); if (m) n = `${m[2]} ${m[1]}`;   // "Chen, Maya" is Maya Chen
  return /@/.test(n) ? '' : n;
};

/** The people in a To or Cc header. Commas inside quotes and angle brackets do not split; a group's label is dropped. */
export function parseAddresses(header: string): Address[] {
  const out: Address[] = []; let part = '', quoted = false, angle = false;
  const push = () => {
    const s = part.replace(/^[^:<"]*:(?=[^/])/, '').replace(/;\s*$/, '').trim(); part = ''; if (!s) return;
    const m = /^(.*)<([^<>\s]+@[^<>\s]+)>\s*$/.exec(s) || /^()([^\s<>"]+@[^\s<>"]+)$/.exec(s); if (!m) return;
    out.push({ name: tidyName(m[1]), email: m[2].toLowerCase() });
  };
  for (let i = 0; i < header.length; i++) {
    const c = header[i];
    if (c === '\\' && quoted) { part += c + (header[++i] || ''); continue; }
    if (c === '"') quoted = !quoted; else if (!quoted && c === '<') angle = true; else if (!quoted && c === '>') angle = false;
    if (c === ',' && !quoted && !angle) push(); else part += c;
  }
  push(); return out;
}

const ROBOT = /^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|mailer-daemon|postmaster|bounces?|support|help|info|hello|hi|team|sales|billing|accounts?|admin|newsletter|news|updates?|alerts?|marketing|contact|feedback|service|orders?|receipts?|invoices?|jobs|careers|press|security|privacy|legal|unsubscribe|calendar-notification|reply|comments?|invitations?|events?)([-+._].*)?$/;
/** False for the addresses that are a system and not a person: no-reply, support, a mailing list, a long machine-made address. */
export function isPerson(email: string): boolean {
  const [local, domain] = email.toLowerCase().split('@'); if (!local || !domain) return false;
  if (ROBOT.test(local) || /\b(noreply|no-reply|unsubscribe|bounce)\b/.test(local)) return false;
  if (/(^|\.)(googlegroups\.com|groups\.io|calendar\.google\.com|docs\.google\.com|github\.com|slack\.com|intercom-mail\.com|mailchimp\.com|sendgrid\.net|amazonses\.com)$|^reply\.|\.reply\./.test(domain)) return false;
  return local.length <= 40 && !/[0-9a-f]{16,}/.test(local) && !/\d{6,}/.test(local);
}
/** A name guessed from an address written as first.last, for when the header gave none. Empty when it does not look like one. */
export function nameFrom(email: string): string {
  const parts = email.split('@')[0].split('+')[0].split(/[._-]/).filter(Boolean);
  if (parts.length < 2 || parts.length > 3 || !parts.every(p => /^[a-z]{2,}$/i.test(p))) return '';
  return parts.map(p => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}
const FREE = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'hey.com', 'fastmail.com', 'gmx.com', 'comcast.net', 'att.net', 'sbcglobal.net', 'verizon.net']);
/** True for an address at a mail service anyone can sign up for, which says nothing about where they work. */
export const isPersonal = (email: string) => FREE.has(email.split('@')[1] || '');

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/**
 * Everyone the sent messages were written to: how many times, and when last. `mine` are your own addresses, which
 * are left out. People who shared a message of six recipients or fewer are paired; a mailing to a crowd pairs nobody.
 */
export function gather(messages: Sent[], mine: string[]): Omit<MailFound, 'me'> {
  const self = new Set(mine.map(m => m.toLowerCase()));
  const by = new Map<string, { n: number; last: number; names: Map<string, number> }>(), pairs = new Map<string, number>();
  for (const m of messages) {
    const seen = new Map<string, string>();
    for (const a of [...parseAddresses(m.to || ''), ...parseAddresses(m.cc || '')]) if (!self.has(a.email) && isPerson(a.email) && !seen.has(a.email)) seen.set(a.email, a.name);
    for (const [email, name] of seen) {
      const p = by.get(email) || { n: 0, last: 0, names: new Map<string, number>() }; by.set(email, p);
      p.n++; if (m.at > p.last) p.last = m.at; if (name) p.names.set(name, (p.names.get(name) || 0) + 1);
    }
    const on = [...seen.keys()].sort();
    if (on.length >= 2 && on.length <= 6) for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const k = on[i] + '\n' + on[j]; pairs.set(k, (pairs.get(k) || 0) + 1); }
  }
  const people: Correspondent[] = [...by].map(([email, p]) => {
    const said = [...p.names].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] || '', guess = said || nameFrom(email);
    return { email, name: guess || email.split('@')[0], n: p.n, last: p.last ? day(p.last) : '', sure: !!said || (!!guess && p.n > 1) };
  }).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
  return { people, pairs: [...pairs].map(([k, n]) => [...k.split('\n'), n] as [string, string, number]).sort((a, b) => b[2] - a[2]).slice(0, 3000), read: messages.length };
}
