import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { fromCsv, fromFile, fromVcards, nameKey, parseCsv } from '@/lib/importers';
import { isZip, unzipOne } from '@/lib/unzip';

const LINKEDIN = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing. You will only see email addresses for connections who allowed it, ""as described"" here."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Maya,Chen,https://www.linkedin.com/in/mayachen,,Notion,"Head of Design, Systems",12 Nov 2024
José,Álvarez,https://www.linkedin.com/in/jose-a,jose@example.com,"Acme, Inc.",Partner,03 Jan 2019
,,,,,,
`;

describe('spreadsheets', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    expect(parseCsv('a,"b,1","c ""q""","d\ne"\r\nf,g')).toEqual([['a', 'b,1', 'c "q"', 'd\ne'], ['f', 'g']]);
  });
  it('reads LinkedIn connections, skipping the notes above the headings and the blank rows', () => {
    const got = fromCsv(LINKEDIN);
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ name: 'Maya Chen', company: 'Notion', title: 'Head of Design, Systems', linkedin: 'https://www.linkedin.com/in/mayachen', email: '' });
    expect(got[1]).toMatchObject({ name: 'José Álvarez', company: 'Acme, Inc.', email: 'jose@example.com' });
  });
  it('reads a Google contacts export, taking the first of several emails', () => {
    const got = fromCsv('Name,Given Name,Family Name,Organization 1 - Name,Organization 1 - Title,E-mail 1 - Value,Phone 1 - Value,Address 1 - City,Address 1 - Region\nSam Okafor,Sam,Okafor,Stripe,Engineer,sam@a.com ::: sam@b.com,+1 512 555 0100,Austin,TX\n');
    expect(got).toEqual([{ name: 'Sam Okafor', email: 'sam@a.com', phone: '+1 512 555 0100', company: 'Stripe', title: 'Engineer', city: 'Austin', state: 'TX', linkedin: '' }]);
  });
  it('finds nobody in a file with no name column', () => { expect(fromCsv('a,b\n1,2\n')).toEqual([]); });
});

const CARDS = `BEGIN:VCARD\r
VERSION:3.0\r
N:Rao;Nadia;;;\r
FN:Nadia Rao\r
ORG:Figma;Design\r
TITLE:Design Lead\r
item1.EMAIL;type=INTERNET;type=WORK:nadia@figma.example\r
EMAIL;type=INTERNET;type=HOME;type=pref:nadia@home.example\r
TEL;type=CELL:+1 (415) 555-0199\r
ADR;type=WORK:;;1 Market St;San Francisco;CA;94105;USA\r
item2.ADR;type=HOME:;;9 Elm\\, Apt 2;Oakland;CA;94607;USA\r
X-SOCIALPROFILE;type=linkedin:https://www.linkedin.com/in/nadiarao\r
PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQAAAQABAAD\r
 /2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8Q\r
END:VCARD\r
BEGIN:VCARD\r
VERSION:3.0\r
N:;;;;\r
FN:Delta Air Lines\r
ORG:Delta Air Lines;\r
X-ABShowAs:COMPANY\r
TEL:+1 800 221 1212\r
END:VCARD\r
BEGIN:VCARD\r
VERSION:2.1\r
N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=BCrgen\r
TEL;CELL:+49 30 555\r
END:VCARD\r
`;

describe('contact cards', () => {
  const got = fromVcards(CARDS);
  it('reads a person, preferring the marked email and the home address', () => {
    expect(got[0]).toEqual({ name: 'Nadia Rao', email: 'nadia@home.example', phone: '+1 (415) 555-0199', company: 'Figma', title: 'Design Lead', city: 'Oakland', state: 'CA', linkedin: 'https://www.linkedin.com/in/nadiarao' });
  });
  it('leaves out company cards', () => { expect(got.map(c => c.name)).not.toContain('Delta Air Lines'); });
  it('builds a name from its parts when there is no display name, decoding old encodings', () => { expect(got[1]).toMatchObject({ name: 'Jürgen Müller', phone: '+49 30 555' }); });
  it('tells cards from spreadsheets by what the file holds', () => { expect(fromFile(CARDS)).toHaveLength(2); expect(fromFile(LINKEDIN)).toHaveLength(2); });
});

describe('names', () => {
  it('treats spellings of one name alike', () => { expect(nameKey('  José  Álvarez ')).toBe(nameKey('jose alvarez')); expect(nameKey("O'Brien, Pat")).toBe('o brien pat'); });
});

/** A small archive, built by hand the way zip files are laid out. */
function zip(files: { name: string; text: string; store?: boolean }[]): Uint8Array {
  const enc = new TextEncoder(), chunks: Uint8Array[] = [], central: Uint8Array[] = []; let at = 0;
  const head = (sig: number, len: number) => { const b = new Uint8Array(len); new DataView(b.buffer).setUint32(0, sig, true); return b; };
  for (const f of files) {
    const name = enc.encode(f.name), raw = enc.encode(f.text), data = f.store ? raw : new Uint8Array(deflateRawSync(raw));
    const local = head(0x04034b50, 30), lv = new DataView(local.buffer); lv.setUint16(8, f.store ? 0 : 8, true); lv.setUint32(18, data.length, true); lv.setUint32(22, raw.length, true); lv.setUint16(26, name.length, true);
    const cd = head(0x02014b50, 46), cv = new DataView(cd.buffer); cv.setUint16(10, f.store ? 0 : 8, true); cv.setUint32(20, data.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, at, true);
    chunks.push(local, name, data); central.push(cd, name); at += 30 + name.length + data.length;
  }
  const cdLen = central.reduce((n, b) => n + b.length, 0), end = head(0x06054b50, 22), ev = new DataView(end.buffer);
  ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdLen, true); ev.setUint32(16, at, true);
  const all = [...chunks, ...central, end], out = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}

describe('zip files', () => {
  const z = zip([{ name: 'Profile.csv', text: 'First Name,Last Name\nKris,G\n' }, { name: 'Basic/Connections.csv', text: LINKEDIN }, { name: 'plain.vcf', text: CARDS, store: true }]);
  it('knows a zip from other files', () => { expect(isZip(z)).toBe(true); expect(isZip(new TextEncoder().encode(LINKEDIN))).toBe(false); });
  it('unpacks the connections file from LinkedIn’s archive', async () => {
    const got = await unzipOne(z, n => /(^|\/)connections\.csv$/i.test(n));
    expect(fromCsv(new TextDecoder().decode(got!))).toHaveLength(2);
  });
  it('reads a file stored without compression, and reports a missing one', async () => {
    expect(fromVcards(new TextDecoder().decode((await unzipOne(z, n => n === 'plain.vcf'))!))).toHaveLength(2);
    expect(await unzipOne(z, n => n === 'nope')).toBeNull();
  });
});
