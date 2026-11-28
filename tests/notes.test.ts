import { describe, expect, test } from 'vitest';
import { atMatches, atToken, fromLegacy, mentioned, noteSnippet, noteTitle, whenLabel } from '@/lib/notes';

describe('a note\'s title and snippet', () => {
  test('the first line is the title, the rest is the snippet', () => {
    const body = 'Dinner at Uchi\nTalked about the Denver move.\nShe wants an intro to Priya.';
    expect(noteTitle(body)).toBe('Dinner at Uchi'); expect(noteSnippet(body)).toBe('Talked about the Denver move. She wants an intro to Priya.');
  });
  test('a one-line note has no snippet, and an empty one still has a name', () => {
    expect(noteSnippet('Just one line')).toBe(''); expect(noteTitle('   ')).toBe('New note'); expect(noteTitle('\n\nSecond line first')).toBe('Second line first');
  });
});

describe('whenLabel', () => {
  const now = new Date(2026, 10, 28, 15);
  test.each([
    [new Date(2026, 10, 28, 9), 'Today'], [new Date(2026, 10, 27, 23), 'Yesterday'], [new Date(2026, 10, 7, 12), 'Nov 7'], [new Date(2025, 11, 31, 12), 'Dec 31, 2025'],
  ])('%s', (d, label) => { expect(whenLabel(d.toISOString(), now)).toBe(label); });
  test('a date that cannot be read shows nothing', () => { expect(whenLabel('not a date', now)).toBe(''); });
});

describe('people a note names', () => {
  const people = [{ id: 'a', name: 'Maya Chen' }, { id: 'b', name: 'Nadia Rao' }, { id: 'c', name: 'Bo' }, { id: 'd', name: 'Chen Wei' }];
  test('full names are found, in the order they appear, whatever the case or punctuation', () => {
    expect(mentioned('Lunch with nadia rao, then MAYA CHEN joined.', people)).toEqual(['b', 'a']);
  });
  test('a first name alone, a single-word name, or part of a longer word links nobody', () => {
    expect(mentioned('Maya said hello to Bo.', people)).toEqual([]);
    expect(mentioned('Maya Chenoweth is someone else.', people)).toEqual([]);
  });
  test('a note with no names links nobody', () => { expect(mentioned('Remember to book the room.', people)).toEqual([]); });
});

describe('notes from before they could link several people', () => {
  let n = 0; const id = () => 'new' + (++n);
  const now = new Date(2026, 10, 28, 12);
  const out = fromLegacy({ p1: [{ k: 'Family', t: 'Two kids.', d: 'Nov 7' }, { k: 'Fact', t: 'Moving to Denver.', d: 'Nov 20', id: 'kept' }], p2: [{ t: 'No kind or date' }, { k: 'Other', t: '' }] }, now, id);
  test('each becomes a note linked to the person it was kept under', () => {
    expect(out.length).toBe(3);
    expect(out.find(x => x.body === 'Two kids.')).toMatchObject({ kind: 'Family', people: ['p1'] });
    expect(out.find(x => x.body === 'No kind or date')).toMatchObject({ kind: 'Other', people: ['p2'] });
  });
  test('ids are kept where there was one, dates are read in the current year, newest first', () => {
    expect(out.find(x => x.body === 'Moving to Denver.')!.id).toBe('kept');
    expect(new Date(out.find(x => x.body === 'Two kids.')!.at).getMonth()).toBe(10);
    expect(out.map(x => x.at)).toEqual([...out.map(x => x.at)].sort().reverse());
  });
});

describe('linking a name with @', () => {
  const people = [{ name: 'Maya Chen' }, { name: 'Marcus Carver' }, { name: 'Nadia Rao' }, { name: 'Chen Wei' }];
  test('sees the name being typed after an @', () => {
    expect(atToken('lunch with @may', 15)).toEqual({ from: 11, typed: 'may' });
    expect(atToken('@', 1)).toEqual({ from: 0, typed: '' });
    expect(atToken('saw @maya ch', 12)).toEqual({ from: 4, typed: 'maya ch' });
  });
  test('ignores an @ inside an address, and one the cursor has left', () => {
    expect(atToken('write to kris@example.com', 25)).toBeNull();
    expect(atToken('@maya said hello to everyone there', 34)).toBeNull();
    expect(atToken('lunch with @may and more', 10)).toBeNull();
  });
  test('offers names that start with what was typed, then later words', () => {
    expect(atMatches('ma', people).map(p => p.name)).toEqual(['Marcus Carver', 'Maya Chen']);
    expect(atMatches('chen', people).map(p => p.name)).toEqual(['Chen Wei', 'Maya Chen']);
    expect(atMatches('maya c', people).map(p => p.name)).toEqual(['Maya Chen']);
    expect(atMatches('zz', people)).toEqual([]);
  });
});
