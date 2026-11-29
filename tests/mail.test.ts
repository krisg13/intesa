import { describe, expect, test } from 'vitest';
import { gather, isPerson, isPersonal, nameFrom, parseAddresses } from '../supabase/functions/_shared/mail';

describe('addresses in a header', () => {
  test('names, bare addresses, quotes and commas inside quotes', () => {
    expect(parseAddresses('Maya Chen <Maya@Notion.so>, omar@ramp.com, "Rao, Nadia" <nadia@figma.com>, "Sean \\"S\\" O\'Connor" <sean@x.io>')).toEqual([
      { name: 'Maya Chen', email: 'maya@notion.so' }, { name: '', email: 'omar@ramp.com' }, { name: 'Nadia Rao', email: 'nadia@figma.com' }, { name: 'Sean "S" O\'Connor', email: 'sean@x.io' }]);
  });
  test('encoded names, a name that is just the address, a group, and nonsense', () => {
    expect(parseAddresses('=?UTF-8?B?QWxleGFuZGVyIE3DvGxsZXI=?= <alex@tu.de>')).toEqual([{ name: 'Alexander Müller', email: 'alex@tu.de' }]);
    expect(parseAddresses('=?utf-8?Q?Jos=C3=A9_Ruiz?= <jose@x.es>')).toEqual([{ name: 'José Ruiz', email: 'jose@x.es' }]);
    expect(parseAddresses('"maya@notion.so" <maya@notion.so>')).toEqual([{ name: '', email: 'maya@notion.so' }]);
    expect(parseAddresses('Friends: Ann <ann@x.io>, bo@x.io;')).toEqual([{ name: 'Ann', email: 'ann@x.io' }, { name: '', email: 'bo@x.io' }]);
    expect(parseAddresses('undisclosed-recipients:;')).toEqual([]);
    expect(parseAddresses('')).toEqual([]);
  });
});

describe('people and machines', () => {
  test('systems are told from people by their address', () => {
    for (const e of ['maya@notion.so', 'kris.g@gmail.com', 'jo@support-co.com']) expect(isPerson(e)).toBe(true);
    for (const e of ['noreply@github.com', 'no-reply@x.com', 'support@stripe.com', 'team@linear.app', 'billing+123@x.com', 'reply-8f3a9c1d22e4b7a6c9d0@mail.x.com', 'friends@googlegroups.com', 'x@reply.github.com', 'invoice-99812345@x.com']) expect(isPerson(e)).toBe(false);
  });
  test('a name is guessed only from first.last', () => {
    expect(nameFrom('maya.chen@notion.so')).toBe('Maya Chen');
    expect(nameFrom('nadia_rao+work@figma.com')).toBe('Nadia Rao');
    expect(nameFrom('mchen@notion.so')).toBe('');
    expect(nameFrom('m.c.k.j@x.io')).toBe('');
  });
  test('free mail is personal', () => { expect(isPersonal('a@gmail.com')).toBe(true); expect(isPersonal('a@notion.so')).toBe(false); });
});

describe('who you write to', () => {
  const at = (d: string) => Date.parse(d + 'T12:00:00Z');
  const sent = [
    { to: 'Maya Chen <maya@notion.so>, Omar Haddad <omar@ramp.com>', cc: '', at: at('2026-11-20') },
    { to: 'maya@notion.so', cc: 'Omar <omar@ramp.com>, Me <me@auvo.test>', at: at('2026-11-25') },
    { to: 'Maya C <maya@notion.so>', cc: 'noreply@calendar.test, support@x.com', at: at('2026-10-01') },
    { to: 'nadia.rao@figma.com', cc: '', at: at('2026-09-09') },
    { to: 'zq7@x.io', cc: '', at: at('2026-09-01') },
    { to: Array.from({ length: 9 }, (_, i) => `p${i}@crowd.test`).join(', '), cc: 'maya@notion.so', at: at('2026-08-01') },
  ];
  const found = gather(sent, ['ME@auvo.test']);
  test('counted, dated, named and ordered by how often', () => {
    expect(found.read).toBe(6);
    expect(found.people.slice(0, 2)).toEqual([
      { email: 'maya@notion.so', name: 'Maya Chen', n: 4, last: '2026-11-25', sure: true },
      { email: 'omar@ramp.com', name: 'Omar Haddad', n: 2, last: '2026-11-25', sure: true }]);
    expect(found.people.find(p => p.email === 'nadia.rao@figma.com')).toEqual({ email: 'nadia.rao@figma.com', name: 'Nadia Rao', n: 1, last: '2026-09-09', sure: false });
    expect(found.people.find(p => p.email === 'zq7@x.io')).toMatchObject({ name: 'zq7', sure: false });
    expect(found.people.some(p => /auvo|support|noreply/.test(p.email))).toBe(false);
  });
  test('people on the same small message are paired; a crowd is not', () => {
    expect(found.pairs).toEqual([['maya@notion.so', 'omar@ramp.com', 2]]);
  });
});
