import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findPlace, fold, parsePlaces, placeLabel, suggestPlaces, suggestSchools } from '@/lib/places';

const g = parsePlaces(readFileSync(new URL('../public/data/cities.tsv', import.meta.url), 'utf8'));
const schools = readFileSync(new URL('../public/data/schools.tsv', import.meta.url), 'utf8').split('\n').map(l => l.split('\t')[0]).filter(Boolean);
const region = (cc: string) => ({ GB: 'United Kingdom', FR: 'France', CA: 'Canada', US: 'United States', BR: 'Brazil' } as Record<string, string>)[cc] || cc;
const at = (t: string) => { const p = findPlace(g, t, region); return p ? `${p.name}|${p.admin}|${p.cc}` : null; };

describe('finding a place from what was typed', () => {
  it('takes the biggest place of a bare name', () => {
    expect(at('Austin')).toBe('Austin|TX|US'); expect(at('London')).toBe('London|ENG|GB'); expect(at('Portland')).toBe('Portland|OR|US');
  });
  it('lets a state or country pick between places of one name', () => {
    expect(at('Springfield, IL')).toBe('Springfield|IL|US'); expect(at('Springfield, Illinois')).toBe('Springfield|IL|US');
    expect(at('Portland, Maine')).toBe('Portland|ME|US'); expect(at('London, Canada')).toBe('London|08|CA'); expect(at('Paris, France')).toBe('Paris|11|FR');
    expect(at('Austin, TX, USA')).toBe('Austin|TX|US'); expect(at('London, UK')).toBe('London|ENG|GB');
  });
  it('reads a state written without a comma', () => { expect(at('Austin TX')).toBe('Austin|TX|US'); expect(at('Portland Maine')).toBe('Portland|ME|US'); expect(at('New York NY')).toBe('New York City|NY|US'); });
  it('knows the names people actually use', () => {
    expect(at('NYC')).toBe('New York City|NY|US'); expect(at('New York')).toBe('New York City|NY|US'); expect(at('SF')).toBe('San Francisco|CA|US');
    expect(at('Washington, DC')).toBe('Washington|DC|US'); expect(at('St. Louis')).toBe('St. Louis|MO|US'); expect(at('Saint Louis')).toBe('St. Louis|MO|US');
  });
  it('ignores case and accents', () => { expect(at('sao paulo')).toBe(at('São Paulo')); expect(at('AUSTIN')).toBe('Austin|TX|US'); expect(fold(' São  Paulo. ')).toBe('sao paulo'); });
  it('finds small towns', () => { expect(at('Hillsborough, CA')).toBe('Hillsborough|CA|US'); expect(at('Marfa, TX')).toBe('Marfa|TX|US'); });
  it('falls back to the biggest when the qualifier fits nothing, and gives up on unknown names', () => {
    expect(at('Austin, Narnia')).toBe('Austin|TX|US'); expect(at('Zzyzx Qqq')).toBeNull(); expect(at('')).toBeNull();
  });
});

describe('writing a place down', () => {
  it('is bare for the biggest of its name and qualified otherwise, and reads back to the same place', () => {
    const austin = findPlace(g, 'Austin')!, il = findPlace(g, 'Springfield, IL')!, lon = findPlace(g, 'London, Canada', region)!;
    expect(placeLabel(g, austin, region)).toBe('Austin'); expect(placeLabel(g, il, region)).toBe('Springfield, IL'); expect(placeLabel(g, lon, region)).toBe('London, Canada');
    for (const p of [austin, il, lon]) expect(findPlace(g, placeLabel(g, p, region), region)).toBe(p);
  });
});

describe('suggesting as you type', () => {
  const names = (t: string) => suggestPlaces(g, t, 6, region).map(p => placeLabel(g, p, region));
  it('offers the biggest matches first', () => { expect(names('aus')[0]).toBe('Austin'); expect(names('san f')[0]).toBe('San Francisco'); });
  it('narrows by a typed state', () => { expect(names('spring, il')[0]).toBe('Springfield, IL'); expect(names('portland, m')).toContain('Portland, ME'); });
  it('waits for two letters', () => { expect(names('a')).toEqual([]); });
  it('finds schools by any words in the name', () => {
    expect(suggestSchools(schools, 'texas austin')).toContain('The University of Texas at Austin');
    expect(suggestSchools(schools, 'stanf')[0]).toBe('Stanford University'); expect(suggestSchools(schools, 'x')).toEqual([]);
  });
});
