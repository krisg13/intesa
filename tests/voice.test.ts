import { describe, expect, test } from 'vitest';
import { edits, find, fit, heard, sound, type Known } from '../supabase/functions/_shared/match';
import { checkPlan, type Resolve } from '../supabase/functions/_shared/voice';

const person = (id: string, name: string, more: Partial<Known> = {}): Known => ({ id, name, title: '', company: '', city: '', school: '', tags: [], ring: 1, met_where: '', ...more });
const MAP: Known[] = [
  person('1', 'Maya Chen', { title: 'Designer', company: 'Notion', city: 'Austin' }),
  person('2', 'Maya Patel', { company: 'Stripe', ring: 2 }),
  person('3', 'Nadia Rao', { company: 'Figma', tags: ['cycling'] }),
  person('4', 'Sean O’Connor', { city: 'Boston' }),
  person('5', 'Stephen Katz'),
  person('6', 'Will Grant'),
  person('7', 'Alexander Müller', { school: 'Michigan' }),
  person('8', 'May Lindqvist'),
];
const names = (xs: Known[]) => xs.map(p => p.name);

describe('names by ear', () => {
  test('words that sound alike share a key', () => {
    expect(sound('Sean')).toBe(sound('Shawn'));
    expect(sound('Stephen')).toBe(sound('Steven'));
    expect(sound('Catherine')).toBe(sound('Katharine'));
    expect(sound('Maya')).not.toBe(sound('Nadia'));
  });
  test('edit distance gives up early', () => {
    expect(edits('maia', 'maya')).toBe(1);
    expect(edits('chen', 'chen')).toBe(0);
    expect(edits('maya', 'alexander')).toBeGreaterThan(2);
  });
  test('a near spelling fits; an unrelated word does not', () => {
    expect(fit('maia', 'maya')).toBeGreaterThan(0.7);
    expect(fit('shawn', 'sean')).toBeGreaterThan(0.6);
    expect(fit('lunch', 'maya')).toBe(0);
    expect(fit('rau', 'rao')).toBe(0);            // too short to trust unless asked for
    expect(fit('rau', 'rao', true)).toBeGreaterThan(0.5);
    expect(fit('alex', 'alexander', true)).toBeGreaterThan(0.5);
  });
});

describe('who was mentioned', () => {
  test('finds people named in a sentence, however the phone spelled them', () => {
    const got = names(heard('had lunch with maia chen and shawn oconnor yesterday', MAP));
    expect(got[0]).toBe('Maya Chen');
    expect(got).toContain('Sean O’Connor');
    expect(got).toContain('Maya Patel');          // the same first name is still a candidate
    expect(got).not.toContain('Nadia Rao');
  });
  test('a common word is not a name on its own', () => {
    expect(names(heard('i will call her in may when she has the time', MAP))).toEqual([]);
    expect(names(heard('saw will grant at the gym', MAP))).toEqual(['Will Grant']);
  });
  test('nothing said, nobody found', () => { expect(heard('', MAP)).toEqual([]); });
});

describe('searching the map', () => {
  test('a full name comes first, then others who share part of it', () => {
    expect(names(find('Maya Chen', MAP)).slice(0, 2)).toEqual(['Maya Chen', 'Maya Patel']);
  });
  test('names are matched by sound and by short form', () => {
    expect(names(find('Steven Cats', MAP))[0]).toBe('Stephen Katz');
    expect(names(find('Nadia Rau', MAP))[0]).toBe('Nadia Rao');
    expect(names(find('alex muller', MAP))[0]).toBe('Alexander Müller');
  });
  test('anything else on a person can be searched for', () => {
    expect(names(find('Notion', MAP))).toEqual(['Maya Chen']);
    expect(names(find('cycling', MAP))).toEqual(['Nadia Rao']);
    expect(names(find('michigan', MAP))).toEqual(['Alexander Müller']);
    expect(find('zzz', MAP)).toEqual([]);
  });
});

describe('checking a plan', () => {
  const to: Resolve = { person: h => ({ p1: 'id-maya', p2: 'id-nadia' } as Record<string, string>)[h] ?? null, todo: h => (h === 't1' ? { id: 'id-todo', title: 'Send the deck' } : null) };
  test('handles become ids and a new person can be referred to', () => {
    const plan = checkPlan({ say: 'Noted lunch with Maya.', ask: false, show: [], actions: [
      { do: 'add_note', body: ' Lunch at Loro.\nMoving to Austin. ', kind: 'Conversation', people: ['p1', 'new1', 'p9'] },
      { do: 'add_person', ref: 'new1', name: 'Priya  Shah', mentioned_only: false, set: [{ field: 'company', value: 'Notion' }, { field: 'salary', value: '1' }], tags: ['Design'], knows: ['p1'] },
      { do: 'update_person', person: 'p1', set: [{ field: 'city', value: 'Austin' }], add_tags: [] },
      { do: 'add_todo', title: 'Send Maya the deck', due_on: '2026-12-04', person: 'p1' },
      { do: 'done_todo', todo: 't1' },
      { do: 'connect', a: 'p1', b: 'p2' },
    ] }, to);
    expect(plan.actions.map(a => a.do)).toEqual(['add_person', 'add_note', 'update_person', 'add_todo', 'done_todo', 'connect']);
    expect(plan.actions[0]).toEqual({ do: 'add_person', ref: 'new1', name: 'Priya Shah', mentioned_only: false, set: [{ field: 'company', value: 'Notion' }], tags: ['design'], knows: ['id-maya'] });
    expect(plan.actions[1]).toEqual({ do: 'add_note', body: 'Lunch at Loro.\nMoving to Austin.', kind: 'Conversation', people: ['id-maya', 'new1'] });
    expect(plan.actions[4]).toEqual({ do: 'done_todo', todo: 'id-todo', title: 'Send the deck' });
  });
  test('anything that points at nobody is left out', () => {
    const plan = checkPlan({ say: 'x', ask: false, show: ['p1', 'p7'], actions: [
      { do: 'update_person', person: 'p7', set: [{ field: 'city', value: 'Austin' }], add_tags: [] },
      { do: 'update_person', person: 'p1', set: [], add_tags: [] },
      { do: 'done_todo', todo: 't9' }, { do: 'connect', a: 'p1', b: 'p1' }, { do: 'add_note', body: '  ', kind: 'Conversation', people: ['p1'] },
      { do: 'add_todo', title: 'Call', due_on: 'Friday', person: 'p7' }, { do: 'delete_everything' }, null,
    ] }, to);
    expect(plan.actions).toEqual([{ do: 'add_todo', title: 'Call', due_on: '', person: '' }]);
    expect(plan.show).toEqual(['id-maya']);
  });
  test('a question carries no changes', () => {
    const plan = checkPlan({ say: 'Maya Chen or Maya Patel?', ask: true, show: [], actions: [{ do: 'add_note', body: 'x', kind: 'Fact', people: ['p1'] }] }, to);
    expect(plan).toEqual({ say: 'Maya Chen or Maya Patel?', ask: true, actions: [], show: [] });
  });
  test('nonsense in, an empty plan out', () => {
    expect(checkPlan('hello', to)).toEqual({ say: '', ask: false, actions: [], show: [] });
    expect(checkPlan(null, to)).toEqual({ say: '', ask: false, actions: [], show: [] });
  });
});

import { byDue, dayOf, dueLabel, planLines } from '../src/lib/todos';
import type { Action } from '../supabase/functions/_shared/voice';

describe('to-dos and plan lines', () => {
  const now = new Date(2026, 10, 29, 15);   // Sunday Nov 29, 2026, in whatever zone the test runs
  test('a due date reads the way it would be said', () => {
    expect(dayOf(now)).toBe('2026-11-29');
    expect(dueLabel('2026-11-29', now)).toBe('today');
    expect(dueLabel('2026-11-30', now)).toBe('tomorrow');
    expect(dueLabel('2026-12-04', now)).toBe('Fri Dec 4');
    expect(dueLabel('2027-01-08', now)).toBe('Fri Jan 8, 2027');
    expect(dueLabel('2026-11-28', now)).toBe('yesterday');
    expect(dueLabel('2026-11-21', now)).toBe('8 days late');
    expect(dueLabel('', now)).toBe('');
  });
  test('dated things come first, soonest on top', () => {
    const t = (id: string, due: string, at: string) => ({ id, title: id, due, person: '', at });
    expect(byDue([t('c', '', '2026-11-02'), t('b', '2026-12-04', '2026-11-03'), t('d', '', '2026-11-01'), t('a', '2026-11-30', '2026-11-04')]).map(x => x.id)).toEqual(['a', 'b', 'd', 'c']);
  });
  test('each change reads as a plain line', () => {
    const names: Record<string, string> = { m: 'Maya Chen', o: 'Omar Haddad', new1: 'Priya Shah' };
    const actions: Action[] = [
      { do: 'add_person', ref: 'new1', name: 'Priya Shah', mentioned_only: false, set: [{ field: 'title', value: 'Designer' }, { field: 'company', value: 'Notion' }, { field: 'city', value: 'Austin' }, { field: 'met_where', value: 'Loro' }, { field: 'phone', value: '555 0100' }], tags: ['design'], knows: ['m'] },
      { do: 'add_person', ref: 'new2', name: 'Raj Mehta', mentioned_only: true, set: [], tags: [], knows: ['new1'] },
      { do: 'update_person', person: 'm', set: [{ field: 'city', value: 'Denver' }], add_tags: ['skiing'] },
      { do: 'add_note', body: 'Lunch at Loro\nMoving in March.', kind: 'Conversation', people: ['m', 'new1', 'o'] },
      { do: 'add_note', body: 'Book the venue', kind: 'Other', people: [] },
      { do: 'add_todo', title: 'Send the deck', due_on: '2026-12-04', person: 'm' },
      { do: 'add_todo', title: 'Book the venue', due_on: '', person: '' },
      { do: 'done_todo', todo: 't', title: 'Intro Maya to Priya' },
      { do: 'connect', a: 'm', b: 'gone' },
    ];
    expect(planLines(actions, ref => names[ref] || '', now)).toEqual([
      { n: 'Add Priya Shah', m: 'Designer at Notion, Austin. Met at Loro. Phone: 555 0100. Interests: design. Knows Maya Chen' },
      { n: 'Add Raj Mehta', m: 'Only mentioned, by Priya Shah' },
      { n: 'Update Maya Chen', m: 'City: Denver. Interests: skiing' },
      { n: 'Note on Maya Chen, Priya Shah and Omar Haddad', m: 'Lunch at Loro. Moving in March.' },
      { n: 'A note', m: 'Book the venue' },
      { n: 'To do: Send the deck', m: 'By Fri Dec 4. About Maya Chen' },
      { n: 'To do: Book the venue', m: '' },
      { n: 'Done: Intro Maya to Priya', m: '' },
      { n: 'Maya Chen knows someone', m: '' },
    ]);
  });
});
