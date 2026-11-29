// What can be said about a to-do from its date alone, and how a proposed set of changes reads in plain lines.
// No page, no storage: all of it is unit-tested.
import type { Action, FieldName } from '../../supabase/functions/_shared/voice';
import type { Todo } from '@/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A calendar day as the phone's own clock has it, YYYY-MM-DD. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };

/** When something is due, the way a person would say it: today, tomorrow, Fri Dec 4, or how late it is. Empty when it has no date. */
export function dueLabel(due: string, now: Date = new Date()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return '';
  const d = fromDay(due), n = Math.round((d.getTime() - fromDay(dayOf(now)).getTime()) / 86400000);
  if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday';
  if (n < 0) return `${-n} days late`;
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : ', ' + d.getFullYear()}`;
}
/** Dated things first, soonest at the top; then the rest, oldest first. */
export function byDue(list: Todo[]): Todo[] {
  return [...list].sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0) || a.at.localeCompare(b.at));
}

const LABEL: Record<FieldName, string> = { title: 'Title', company: 'Company', city: 'City', school: 'School', phone: 'Phone', work_email: 'Work email', personal_email: 'Personal email', linkedin: 'LinkedIn', met_where: 'Met at', met_when: 'Met' };
const and = (names: string[]) => (names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);

/**
 * Each proposed change as a line to read before accepting it: what will happen, and the detail beneath.
 * `nameOf` gives the name for an id, or for a person the same plan adds; an unknown id reads as "someone".
 */
export function planLines(actions: Action[], nameOf: (ref: string) => string, now: Date = new Date()): { n: string; m: string }[] {
  const who = (ref: string) => nameOf(ref) || 'someone';
  return actions.map(a => {
    if (a.do === 'add_person') {
      const get = (f: FieldName) => a.set.find(s => s.field === f)?.value || '';
      const job = [get('title'), get('company')].filter(Boolean).join(' at '), met = [get('met_where'), get('met_when')].filter(Boolean).join(', ');
      const rest = a.set.filter(s => !['title', 'company', 'city', 'met_where', 'met_when'].includes(s.field)).map(s => `${LABEL[s.field]}: ${s.value}`);
      return { n: `Add ${a.name}`, m: [[job, get('city')].filter(Boolean).join(', '), met ? `Met at ${met}` : '', ...rest, a.tags.length ? `Interests: ${a.tags.join(', ')}` : '', a.mentioned_only ? `Only mentioned${a.knows.length ? ', by ' + and(a.knows.map(who)) : ''}` : a.knows.length ? `Knows ${and(a.knows.map(who))}` : ''].filter(Boolean).join('. ') };
    }
    if (a.do === 'update_person') return { n: `Update ${who(a.person)}`, m: [...a.set.map(s => `${LABEL[s.field]}: ${s.value}`), a.add_tags.length ? `Interests: ${a.add_tags.join(', ')}` : ''].filter(Boolean).join('. ') };
    if (a.do === 'add_note') return { n: a.people.length ? `Note on ${and(a.people.map(who))}` : 'A note', m: a.body.split(/\s*\n\s*/).filter(Boolean).map((l, i, all) => (i < all.length - 1 && !/[.!?:;,]$/.test(l) ? l + '.' : l)).join(' ') };
    if (a.do === 'add_todo') { const due = dueLabel(a.due_on, now); return { n: `To do: ${a.title}`, m: [due ? `By ${due}` : '', a.person ? `About ${who(a.person)}` : ''].filter(Boolean).join('. ') }; }
    if (a.do === 'done_todo') return { n: `Done: ${a.title}`, m: '' };
    return { n: `${who(a.a)} knows ${who(a.b)}`, m: '' };
  });
}
