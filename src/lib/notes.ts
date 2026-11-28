// What can be said about a note from its text alone. No page, no storage: all of it is unit-tested.
import type { NoteDoc } from '@/types';

/** A note's first line reads as its title, as in any notes app. */
export function noteTitle(body: string): string { return body.trim().split('\n')[0].trim() || 'New note'; }
/** The rest of a note on one line, for the list. */
export function noteSnippet(body: string): string { return body.trim().split('\n').slice(1).join(' ').replace(/\s+/g, ' ').trim(); }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** When a note was written, the way a person would say it: Today, Yesterday, Nov 7, or Nov 7, 2025 once the year has turned. */
export function whenLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso); if (isNaN(d.getTime())) return '';
  if (sameDay(d, now)) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1); if (sameDay(d, y)) return 'Yesterday';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : ', ' + d.getFullYear()}`;
}

/**
 * The people a note names in full. Only whole names of two words or more count, so "Maya" alone links nobody
 * and "Chen" does not match "Chenoweth". Returned in the order they first appear.
 */
export function mentioned(body: string, people: { id: string; name: string }[]): string[] {
  const text = ' ' + body.toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ') + ' ';
  const hits: { id: string; at: number }[] = [];
  for (const p of people) {
    const name = p.name.toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim();
    if (name.split(' ').length < 2) continue;
    const at = text.indexOf(' ' + name + ' '); if (at >= 0) hits.push({ id: p.id, at });
  }
  return hits.sort((a, b) => a.at - b.at).map(h => h.id);
}

/**
 * Notes kept by an earlier version of the app were stored under one person each, with a date like "Nov 7" and no year.
 * This turns them into notes that link to that person.
 */
export function fromLegacy(byPerson: Record<string, { k?: string; t?: string; d?: string; id?: string }[]>, now: Date = new Date(), newId: () => string): NoteDoc[] {
  const out: NoteDoc[] = [];
  for (const [personId, list] of Object.entries(byPerson || {})) for (const x of list || []) {
    if (!x || !x.t) continue;
    const guess = new Date(`${x.d || ''} ${now.getFullYear()}`);
    out.push({ id: x.id || newId(), body: x.t, kind: x.k || 'Other', at: (isNaN(guess.getTime()) ? now : guess).toISOString(), people: [personId] });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
