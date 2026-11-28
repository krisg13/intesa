import { describe, expect, test } from 'vitest';
import { ruleParse, whenFromPhrase } from '@/voice/parse';

// Saturday 7 November 2026, midday.
const NOW = new Date(2026, 10, 7, 12);

describe('whenFromPhrase', () => {
  test.each([
    ['last night', 'Nov 6, 2026'], ['yesterday', 'Nov 6, 2026'], ['today', 'Nov 7, 2026'], ['tonight', 'Nov 7, 2026'],
    ['last weekend', 'Oct 31, 2026'], ['last week', 'Oct 2026'], ['last month', 'Oct 2026'], ['on tuesday', 'Nov 3, 2026'],
  ])('%s is %s', (phrase, date) => { expect(whenFromPhrase(phrase, NOW)).toBe(date); });
  test('keeps what it does not recognise, as said', () => { expect(whenFromPhrase('in March', NOW)).toBe('in march'); });
  test('nothing in, nothing out', () => { expect(whenFromPhrase('', NOW)).toBe(''); });
});

describe('ruleParse', () => {
  test('the sentence the feature was designed around', () => {
    expect(ruleParse('Met Maya Chen last night at SXSW with Nadia Rao. She works at Notion and is interesting because she ran design systems at Figma.', NOW)).toEqual({
      name: 'Maya Chen', where: 'SXSW', when: 'Nov 6, 2026', through: 'Nadia Rao', company: 'Notion', title: '', reason: 'She ran design systems at Figma',
    });
  });
  test('"had coffee with" names the person met, not an introducer', () => {
    const r = ruleParse('Had coffee with Omar Haddad yesterday. He is a partner at Sequoia.', NOW);
    expect(r).toMatchObject({ name: 'Omar Haddad', through: '', when: 'Nov 6, 2026', title: 'Partner' });
  });
  test('a place, a weekday and an introducer', () => {
    expect(ruleParse('I ran into Priya Patel at the Driskill bar on Tuesday, introduced by Wei Zhang.', NOW)).toMatchObject({
      name: 'Priya Patel', where: 'Driskill Bar', when: 'Nov 3, 2026', through: 'Wei Zhang',
    });
  });
  test('"works for" gives the company, and is not mistaken for a place', () => {
    expect(ruleParse('Her name is Clara Olsen and she works for Stripe as a designer.', NOW)).toMatchObject({ name: 'Clara Olsen', company: 'Stripe', where: '' });
  });
  test('a sentence with nothing in it fills nothing', () => {
    expect(ruleParse('nothing useful here', NOW)).toEqual({ name: '', where: '', when: '', through: '', company: '', title: '', reason: '' });
  });
  // Known misreads of the rule parser, kept visible. A model reads these correctly; rules alone do not yet.
  test.todo('"He is a partner at Sequoia" should give Sequoia as the company, not the place');
  test.todo('"Her name is Clara Olsen and she works for Stripe as a designer" should give Designer as the title');
});
