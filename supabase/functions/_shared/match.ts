// Finding who a spoken name means. A phone spells names by ear ("Maia Rau" for Maya Rao), so names are compared by
// sound as well as by letter. Pure: no database, no network, so all of it is unit-tested.

/** What the matcher needs to know about someone on the map. */
export interface Known { id: string; name: string; title: string; company: string; city: string; school: string; tags: string[]; ring: number; met_where: string }

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** The words of a phrase, lower case, accents and punctuation removed. */
export const words = (s: string): string[] => fold(s).split(/[^a-z0-9]+/).filter(Boolean)

/**
 * Roughly how a word sounds: its first sound and the consonants after it. Sean and Shawn, Stephen and Steven,
 * Catherine and Katharine come out the same. Short words collide often, so callers only trust this for longer ones.
 */
export function sound(word: string): string {
  let s = fold(word).replace(/[^a-z]/g, '')
  if (!s) return ''
  s = s.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ph/g, 'f').replace(/gh/g, '').replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/v/g, 'f')
  const head = /[aeiouy]/.test(s[0]) ? 'a' : s[0]
  const rest = s.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1')
  return (head + rest).replace(/(.)\1+/g, '$1')
}

/** How many single-letter edits turn one word into the other, giving up past `max`. */
export function edits(a: string, b: string, max = 2): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let best = i
    for (let j = 1; j <= b.length; j++) { row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (row[j] < best) best = row[j] }
    if (best > max) return max + 1
    prev = row
  }
  return prev[b.length]
}

/**
 * How well a heard word fits one word of a name, 0 to 1. `loose` also accepts the weaker fits: a short form
 * (Alex for Alexander), a three-letter near miss (Rau for Rao), short words that merely sound alike.
 */
export function fit(heard: string, name: string, loose = false): number {
  if (heard === name) return 1
  const long = Math.min(heard.length, name.length) >= 4, first = heard[0] === name[0]
  if (long && first && edits(heard, name, 1) <= 1) return 0.8
  if (heard.length >= 4 && name.length >= 3 && sound(heard) === sound(name)) return 0.7
  if (Math.min(heard.length, name.length) >= 7 && first && edits(heard, name, 2) <= 2) return 0.6
  if (!loose) return 0
  if (Math.min(heard.length, name.length) >= 3 && (name.startsWith(heard) || heard.startsWith(name))) return 0.6
  if (heard.length === 3 && name.length === 3 && first && edits(heard, name, 1) <= 1) return 0.6
  if (heard.length >= 2 && name.length >= 2 && first && sound(heard) === sound(name)) return 0.5
  return 0
}

// Words that are also first names. Alone they are not enough to think someone was mentioned.
const COMMON = new Set(('a about after again all also am an and any are art as at be because been before bill but by can chance come could day did do does down each even few find first for from get give go good got grace grant had has have he her here him his hope how i if in into is it its jack joy june just know last like long look made make man many mark may me more most much must my new no not now of off old on one only or other our out over pat people rose said same say see she so some sue take than that the their them then there these they thing think this those time to too two up us use very want was way we well went were what when where which who why will with work would year yes yet you your').split(' '))

/**
 * People whose names turn up in something that was said, likeliest first. A person whose first and last names were
 * both heard ranks above one who shares a single word; a single common word ("will", "may") does not count at all.
 */
export function heard(text: string, people: Known[], limit = 20): Known[] {
  const said = [...new Set(words(text))]
  const hits: { p: Known; score: number }[] = []
  for (const p of people) {
    const name = words(p.name); let score = 0, strong = false
    for (const w of name) {
      if (w.length < 2) continue
      let best = 0
      for (const s of said) { const f = fit(s, w); if (f > best) { best = f; if (!COMMON.has(s) && s.length >= 3) strong = true } }
      score += best
    }
    if (score >= 0.7 && (strong || score > 1)) hits.push({ p, score: score / Math.max(1, Math.min(name.length, 2)) + (score > 1 ? 1 : 0) })
  }
  return hits.sort((a, b) => b.score - a.score || a.p.ring - b.p.ring || a.p.name.localeCompare(b.p.name)).slice(0, limit).map(h => h.p)
}

/**
 * Search the map for a name, or for anything else on a person: company, title, city, school, an interest, where
 * you met. Names are matched by sound; the rest by the words appearing.
 */
export function find(query: string, people: Known[], limit = 8): Known[] {
  const q = words(query); if (!q.length) return []
  const phrase = q.join(' ')
  const hits: { p: Known; score: number }[] = []
  for (const p of people) {
    const name = words(p.name)
    let sum = 0; for (const w of q) { let best = 0; for (const n of name) best = Math.max(best, fit(w, n, true)); sum += best }
    let score = sum > 0 ? sum / q.length : 0
    if (name.join(' ') === phrase) score = 1.2
    if (score < 0.5) {
      const rest = words([p.title, p.company, p.city, p.school, p.met_where, ...(p.tags || [])].join(' ')); const text = ' ' + rest.join(' ') + ' '
      if (text.includes(' ' + phrase + ' ')) score = Math.max(score, 0.48)
      else if (q.every(w => rest.includes(w))) score = Math.max(score, 0.42)
    }
    if (score >= 0.4) hits.push({ p, score })
  }
  return hits.sort((a, b) => b.score - a.score || a.p.ring - b.p.ring || a.p.name.localeCompare(b.p.name)).slice(0, limit).map(h => h.p)
}
