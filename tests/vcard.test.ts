import { describe, expect, test } from 'vitest';
import { socialUrl, vcard } from '@/lib/vcard';
import { asNode } from '@/model';

describe('socialUrl', () => {
  test.each([
    ['maya', 'https://x.com/', 'https://x.com/maya'], ['@maya', 'https://x.com/', 'https://x.com/maya'],
    ['https://www.linkedin.com/in/maya', 'https://www.linkedin.com/in/', 'https://www.linkedin.com/in/maya'],
    ['linkedin.com/in/maya', 'https://www.linkedin.com/in/', 'https://linkedin.com/in/maya'],
  ])('%s', (typed, base, url) => { expect(socialUrl(typed, base)).toBe(url); });
});

describe('vcard', () => {
  const maya = asNode({ id: 'p9', name: 'Maya Chen', title: 'Design; systems', company: 'Notion, Inc', school: 'Michigan', city: 'Austin', tags: ['design'], degree: 1, sources: [],
    workEmail: 'maya@notion.so', phone: '+1 512 555 0100', xhandle: '@maya', where: 'SXSW', when: 'Mar 2026' });
  const lines = vcard(maya).split('\r\n');
  test('is a vCard 3.0 with the name split for the address book', () => {
    expect(lines.slice(0, 4)).toEqual(['BEGIN:VCARD', 'VERSION:3.0', 'N:Chen;Maya;;;', 'FN:Maya Chen']); expect(lines.at(-2)).toBe('END:VCARD');
  });
  test('escapes commas and semicolons', () => { expect(lines).toContain('ORG:Notion\\, Inc'); expect(lines).toContain('TITLE:Design\\; systems'); });
  test('carries reach, profiles and where you met', () => {
    expect(lines).toContain('EMAIL;TYPE=INTERNET,WORK:maya@notion.so'); expect(lines).toContain('TEL;TYPE=CELL:+1 512 555 0100');
    expect(lines).toContain('X-SOCIALPROFILE;TYPE=twitter:https://x.com/maya');
    expect(lines).toContain('NOTE:Added from Intesa. Met at SXSW\\, Mar 2026. School: Michigan. Interests: design'); expect(lines).toContain('X-INTESA-ID:p9');
  });
  test('leaves out what is not known', () => { expect(lines.some(l => l.startsWith('EMAIL;TYPE=INTERNET,HOME'))).toBe(false); });
});
