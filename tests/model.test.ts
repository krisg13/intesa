import { beforeAll, describe, expect, test } from 'vitest';
import { addSampleThreads, buildSample } from '@/data/sample';
import { YOU, adj, bfs, byId, describeTies, findPerson, linkBetween, links, listenTerms, lkey, matchNode, nodes, personRecord, rebuildIndex, shared, sid, suggestionsFor, weighLinks } from '@/model';

// The sample is seeded, so these numbers are the same on every run. If one changes, the order in which the
// generator is consumed has changed, and every sample map in the wild would shift with it.
beforeAll(() => { buildSample(); rebuildIndex(); describeTies(); addSampleThreads(); weighLinks(); });

describe('the sample map', () => {
  test('has 100 people in three rings, and 147 ties', () => {
    const rings = [0, 0, 0, 0]; nodes.forEach(n => rings[n.degree]++);
    expect(nodes.length).toBe(101); expect(rings).toEqual([1, 24, 66, 10]); expect(links.length).toBe(147);
  });
  test('starts with the same people every time', () => {
    expect(nodes.slice(1, 4).map(n => n.name)).toEqual(['Nadia Rao', 'Zara Ellis', 'Yuki Byrne']);
    expect(nodes[30]).toMatchObject({ name: 'Theo Haddad', via: { id: 'p23', how: 'cc', n: 3, last: 'Apr 12' } });
  });
  test('has no duplicate ties', () => {
    const keys = links.map(l => lkey(sid(l.source), sid(l.target))); expect(new Set(keys).size).toBe(keys.length);
  });
  test('gives everyone in the first ring some mail to show', () => {
    for (const n of nodes.filter(n => n.degree === 1)) { expect(n.threads!.length).toBeGreaterThanOrEqual(2); expect(n.emailCount).toBeGreaterThanOrEqual(4); }
  });
});

describe('what is worked out from the map', () => {
  test('every tie has a reason and a weight', () => {
    expect(links[0].reason).toBe('Michigan classmates'); expect(links[0].w).toBe(1.5);
    expect(links.every(l => l.reason && l.w > 0)).toBe(true);
  });
  test('ties are indexed both ways', () => {
    for (const l of links) { expect(adj.get(sid(l.source))!.has(sid(l.target))).toBe(true); expect(adj.get(sid(l.target))!.has(sid(l.source))).toBe(true); }
  });
  test('the path to someone only mentioned runs through someone you know', () => {
    const far = nodes.find(n => n.degree === 3)!; const path = bfs(YOU, far)!;
    expect(path.map(p => p.name)).toEqual(['You', 'Ingrid Osei', 'Nadia Lam']);
    expect(bfs(YOU, null)).toBeNull();
  });
  test('introductions suggested for someone are people they are not tied to, who share ground, strongest first', () => {
    const who = nodes[1]; const sug = suggestionsFor(who);
    expect(sug.length).toBe(3);
    const score = (x: { s: { w: number }[] }) => x.s.reduce((t, y) => t + y.w, 0);
    for (let i = 1; i < sug.length; i++) expect(score(sug[i - 1])).toBeGreaterThanOrEqual(score(sug[i]));
    for (const x of sug) { expect(adj.get(who.id)!.has(x.m.id)).toBe(false); expect(x.m).not.toBe(who); expect(x.s.length).toBeGreaterThan(0); expect([1, 2]).toContain(x.m.degree); }
    expect(suggestionsFor(who, 1).length).toBe(1);
  });
  test('shared ground is weighted: company over school over city', () => {
    expect(shared(nodes[1], nodes[2])).toEqual([{ k: 'school', v: 'Michigan', w: 2 }, { k: 'city', v: 'New York', w: 1 }]);
  });
});

describe('finding people', () => {
  test('search matches any field and says which', () => {
    expect(matchNode(nodes[1], 'nadia')).toEqual({ k: 'name', v: 'Nadia Rao' });
    expect(matchNode(nodes[1], 'notion')).toEqual({ k: 'company', v: 'Notion' });
    expect(matchNode(nodes[1], 'zzz')).toBeNull(); expect(matchNode(YOU, 'you')).toBeNull();
  });
  test('a spoken name resolves by full name, or by first name when only one person has it', () => {
    expect(findPerson('Nadia Rao')!.id).toBe('p1'); expect(findPerson('wei')!.name).toBe('Wei Lam');
    expect(findPerson('nadia')!.name).toBe('Nadia Rao');   // two Nadias: the first on the map wins
    expect(findPerson('Nadia Rao', byId.get('p1')!)).toBeNull(); expect(findPerson('')).toBeNull();
  });
  test.todo('a first name shared by two people should ask, not pick the first');
  test('the recogniser is told at most 100 terms, nearest people first', () => {
    const terms = listenTerms(); expect(terms.length).toBe(100); expect(terms.slice(0, 3)).toEqual(['Nadia Rao', 'Zara Ellis', 'Yuki Byrne']);
    expect(new Set(terms.map(t => t.toLowerCase())).size).toBe(terms.length);
  });
  test('a person saves as plain fields', () => {
    expect(personRecord(nodes[1])).toMatchObject({ name: 'Nadia Rao', company: 'Notion', title: 'Designer', city: 'New York', phone: '', ring: 1 });
    expect(linkBetween(YOU, nodes[1])).toBeUndefined();   // ties hold ids until the simulation starts; see Link
  });
});
