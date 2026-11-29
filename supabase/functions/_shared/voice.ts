// What the voice function hands back to the app: a sentence to show, and the changes it proposes. Nothing here is
// done by the server. The app lists the changes in plain lines and makes them when the person accepts.
// Shared by the function and the app, so a change to the shape fails to compile on both sides. Pure, and unit-tested.

export const KINDS = ['Conversation', 'Family', 'Background', 'Fact', 'Other'] as const
export type Kind = (typeof KINDS)[number]
/** The fields of a person that can be set by voice, by their column names. */
export const FIELDS = ['title', 'company', 'city', 'school', 'phone', 'work_email', 'personal_email', 'linkedin', 'met_where', 'met_when'] as const
export type FieldName = (typeof FIELDS)[number]
export interface FieldValue { field: FieldName; value: string }

/**
 * One proposed change. A person is named by their id, or, for someone this same plan adds, by that addition's `ref`.
 */
export type Action =
  | { do: 'add_person'; ref: string; name: string; mentioned_only: boolean; set: FieldValue[]; tags: string[]; knows: string[] }
  | { do: 'update_person'; person: string; set: FieldValue[]; add_tags: string[] }
  | { do: 'add_note'; body: string; kind: Kind; people: string[] }
  | { do: 'add_todo'; title: string; due_on: string; person: string }
  | { do: 'done_todo'; todo: string; title: string }
  | { do: 'connect'; a: string; b: string }

export interface Plan {
  /** One or two sentences for the person: what was understood, a question, or an answer. */
  say: string
  /** True when `say` is a question that must be answered before anything can be proposed. */
  ask: boolean
  actions: Action[]
  /** People worth showing beside `say`, as when it answers "who do I know at…". */
  show: string[]
}

/** What the app sends: what was said, and what was asked back, oldest first. */
export interface Turn { who: 'you' | 'intesa'; text: string }
export interface Ask { turns: Turn[]; today: string; weekday: string; about?: string }

const str = { type: 'string' } as const
const list = { type: 'array', items: str } as const
const fields = { type: 'array', items: { type: 'object', properties: { field: { type: 'string', enum: FIELDS }, value: str }, required: ['field', 'value'], additionalProperties: false } } as const
const shape = (name: Action['do'], props: Record<string, unknown>) => ({ type: 'object', properties: { do: { type: 'string', enum: [name] }, ...props }, required: ['do', ...Object.keys(props)], additionalProperties: false })

/** The shape the model's final answer must take. People and to-dos are named by the handles it was shown (p3, t1) or by a new person's ref. */
export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    say: str,
    ask: { type: 'boolean' },
    actions: {
      type: 'array',
      items: {
        anyOf: [
          shape('add_person', { ref: str, name: str, mentioned_only: { type: 'boolean' }, set: fields, tags: list, knows: list }),
          shape('update_person', { person: str, set: fields, add_tags: list }),
          shape('add_note', { body: str, kind: { type: 'string', enum: KINDS }, people: list }),
          shape('add_todo', { title: str, due_on: str, person: str }),
          shape('done_todo', { todo: str }),
          shape('connect', { a: str, b: str }),
        ],
      },
    },
    show: list,
  },
  required: ['say', 'ask', 'actions', 'show'],
  additionalProperties: false,
} as const

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const texts = (v: unknown, max: number, each: number) => (Array.isArray(v) ? [...new Set(v.map(x => text(x, each)).filter(Boolean))].slice(0, max) : [])
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s))
function setOf(v: unknown): FieldValue[] {
  const out: FieldValue[] = []
  if (Array.isArray(v)) for (const x of v) {
    const field = x && (x as FieldValue).field, value = text(x && (x as FieldValue).value, 200)
    if ((FIELDS as readonly string[]).includes(field) && value && !out.some(o => o.field === field)) out.push({ field, value })
  }
  return out
}

/** How the function turns the handles the model used into ids. Each returns null for a handle it never issued. */
export interface Resolve { person(handle: string): string | null; todo(handle: string): { id: string; title: string } | null }

/**
 * Turn what the model answered into a plan the app can trust: handles become ids, every reference points at someone
 * real or at a person the plan itself adds, text is trimmed to sane lengths, and anything malformed is left out.
 */
export function checkPlan(raw: unknown, to: Resolve): Plan {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const given = Array.isArray(r.actions) ? (r.actions as Record<string, unknown>[]).filter(a => a && typeof a === 'object').slice(0, 24) : []
  // New people first, so that everything else may refer to them wherever it sits in the list.
  const refs = new Set<string>(), actions: Action[] = []
  for (const a of given) if (a.do === 'add_person') {
    const ref = text(a.ref, 24), name = text(a.name, 120).replace(/\s+/g, ' ')
    if (!ref || !name || refs.has(ref) || to.person(ref)) continue
    refs.add(ref)
    actions.push({ do: 'add_person', ref, name, mentioned_only: a.mentioned_only === true, set: setOf(a.set), tags: texts(a.tags, 8, 40).map(t => t.toLowerCase()), knows: [] })
  }
  const who = (h: unknown): string | null => { const s = text(h, 60); return !s ? null : refs.has(s) ? s : to.person(s) }
  const whos = (v: unknown) => [...new Set(texts(v, 12, 60).map(who).filter((x): x is string => !!x))]
  for (const a of given) {
    if (a.do === 'add_person') { const made = actions.find(x => x.do === 'add_person' && x.ref === text(a.ref, 24)); if (made && made.do === 'add_person' && !made.knows.length) made.knows = whos(a.knows).filter(x => x !== made.ref) }
    else if (a.do === 'update_person') { const person = who(a.person), set = setOf(a.set), add_tags = texts(a.add_tags, 8, 40).map(t => t.toLowerCase()); if (person && !refs.has(person) && (set.length || add_tags.length)) actions.push({ do: 'update_person', person, set, add_tags }) }
    else if (a.do === 'add_note') { const body = text(a.body, 4000); if (body) actions.push({ do: 'add_note', body, kind: (KINDS as readonly string[]).includes(a.kind as string) ? (a.kind as Kind) : 'Conversation', people: whos(a.people) }) }
    else if (a.do === 'add_todo') { const title = text(a.title, 200), due = text(a.due_on, 10); if (title) actions.push({ do: 'add_todo', title, due_on: isDay(due) ? due : '', person: who(a.person) || '' }) }
    else if (a.do === 'done_todo') { const t = to.todo(text(a.todo, 60)); if (t && !actions.some(x => x.do === 'done_todo' && x.todo === t.id)) actions.push({ do: 'done_todo', todo: t.id, title: t.title }) }
    else if (a.do === 'connect') { const x = who(a.a), y = who(a.b); if (x && y && x !== y) actions.push({ do: 'connect', a: x, b: y }) }
  }
  const ask = r.ask === true
  return { say: text(r.say, 600), ask, actions: ask ? [] : actions, show: texts(r.show, 25, 60).map(h => to.person(h)).filter((x): x is string => !!x) }
}
