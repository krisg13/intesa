import 'jsr:@supabase/functions-js@2.108.2/edge-runtime.d.ts'

import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0'
import { pipeline } from 'npm:@supabase/middleware@1'
import { withSupabase, type SupabaseContext } from 'npm:@supabase/server@1'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.108.2'

import { find, heard, type Known } from '../_shared/match.ts'
import { PLAN_SCHEMA, checkPlan, type Ask, type Plan } from '../_shared/voice.ts'

// The listening half of Intesa. The app sends what the person said; Claude works out who and what they meant,
// looking people up on their map as it needs to; the answer is a list of proposed changes. Nothing is written here:
// the app shows the proposal and makes the changes when the person accepts.
//   withSupabase   Verifies the app's session and hands us a client that acts as that person, so Row Level
//                  Security limits every lookup to their own map.
// The Anthropic key is a secret of this function (ANTHROPIC_API_KEY) and never reaches the app.

const MODEL = 'claude-opus-5-5'
/** Most utterances need one look at the map and a short answer; low effort keeps the wait to a few seconds. */
const EFFORT = 'low'
/** Model calls allowed for one utterance: lookups, then the answer. */
const MAX_CALLS = 6
/** Who may spend the key: user ids, comma separated, or * for anyone signed in. Unset, nobody. */
const USERS = (Deno.env.get('VOICE_USERS') || '').split(',').map((s) => s.trim()).filter(Boolean)

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Apikey, X-Client-Info',
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } })

const SYSTEM = `You are the listening half of Intesa, a private map of the people one person knows. They speak to their phone, after a lunch, a call or a party, and you work out what should change on their map: who to add, what to note about whom, what they promised to do. You never change anything yourself. You propose; the app shows your proposal in plain lines and the person accepts it with one tap, so it must be something they would recognise as what they just said.

What you receive is speech turned into text by a phone. Names are often spelled by ear (Maia for Maya, Rau for Rao) and punctuation is rough. Match names by sound against the people you are shown. find_people searches the whole map: names by sound, and also company, title, city, school, interests and where they met. person_details shows what is already written about one person: their notes, who they know, their open to-dos. open_todos lists everything still to do. Look someone up when the people you were given do not settle who is meant, or when you need what is already known. Usually one look is enough, and often none.

What to propose:
- Something that happened or was learned: add_note, linked to everyone it is about. Write it the way the speaker would jot it down, in their words and from their side ("Lunch at Loro. She is moving to Austin in March."). The first line is short and reads as a title. Add nothing they did not say. One occasion is one note, however many people were there.
- A lasting fact that is also a field (a new job, a new city, a phone number): update_person as well as the note. Leave alone any field that was not mentioned.
- Someone not on the map whom the speaker met or dealt with: add_person, with whatever was said about them in set. Fields hold what was said, not a tidier version of it: someone who "runs design" has the title "Runs design", not "Head of Design". met_where is a short name for the place or event ("Loro", "the gym", "SXSW"), and met_when a date as people write one ("Nov 28, 2026", or "Mar 2026" when only the month is known). Someone merely talked about ("her cofounder Raj"): add them only if the speaker would plausibly want to find them later, with mentioned_only true and whoever mentioned them in knows.
- "Remind me", "I need to", "I owe her", "follow up": add_todo, about the person it concerns, with due_on (YYYY-MM-DD) when a time was said and an empty string when not. Work dates out from today's date; a bare weekday means the next one.
- "I sent it", "that is done", about something still open: done_todo.
- Two people know each other, or were introduced: connect.
- A question about the map ("who do I know at Notion?"): answer it in say, put the people in show, and propose nothing. show is only for answering a question; otherwise leave it empty.

When two people on the map fit a name and what was said does not tell them apart, do not guess. Set ask to true, put one short question in say that names the choices, and leave actions empty. A wrong guess files a note under the wrong person, which is worse than one question. Ask about nothing else: not spelling, not missing details, not whether they are sure. Those they can fix on the next screen.

say is shown above your proposed lines, before anything has been done. Make it one short plain sentence naming what you understood, without repeating the detail the lines already carry and without saying that you did or will do anything: "Lunch with Maya, someone new, and a reminder for Friday." When you ask, it is the question; when you answer a question, it is the answer in a sentence or two. No lists and no formatting.

Refer to people by the handles you were shown (p1, p2), to to-dos by theirs (t1), and to someone you are adding by the ref you give them (new1). An empty string means nobody. The speaker is at the centre of the map and is never one of the people on it.`

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'find_people',
    description: 'Search the whole map. Give a name as it was heard, or a company, title, city, school, interest or place. Returns the closest people, each on one line: handle | name | title at company | city | how they are known.',
    strict: true,
    input_schema: { type: 'object', properties: { query: { type: 'string', description: 'A name, or other words to look for' } }, required: ['query'], additionalProperties: false },
  },
  {
    name: 'person_details',
    description: 'Everything on one person: fields, who they are connected to, their latest notes, and their open to-dos with handles.',
    strict: true,
    input_schema: { type: 'object', properties: { person: { type: 'string', description: 'A handle, such as p3' } }, required: ['person'], additionalProperties: false },
  },
  {
    name: 'open_todos',
    description: 'Every to-do not yet done, soonest due first, each on one line: handle | title | due date | who it is about.',
    strict: true,
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
]

/** Short names for people and to-dos, so the model never handles a long id and cannot invent one. */
class Handles {
  #p = new Map<string, string>(); #pid = new Map<string, string>()
  #t = new Map<string, { id: string; title: string }>(); #tid = new Map<string, string>()
  of(id: string) { let h = this.#pid.get(id); if (!h) { h = `p${this.#p.size + 1}`; this.#p.set(h, id); this.#pid.set(id, h) } return h }
  todo(id: string, title: string) { let h = this.#tid.get(id); if (!h) { h = `t${this.#t.size + 1}`; this.#t.set(h, { id, title }); this.#tid.set(id, h) } return h }
  person = (h: string) => this.#p.get(h.trim().toLowerCase()) ?? null
  todoOf = (h: string) => this.#t.get(h.trim().toLowerCase()) ?? null
}

const RING = ['', 'known first-hand', 'seen beside others', 'only mentioned']
const line = (p: Known, h: Handles) => [h.of(p.id), p.name, [p.title, p.company].filter(Boolean).join(' at '), p.city, RING[p.ring] || ''].join(' | ')

/** Everyone on the map. The database returns at most 1,000 rows at a time, so a large map comes in pages. */
async function everyone(db: SupabaseClient): Promise<Known[]> {
  const out: Known[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('people').select('id,name,title,company,city,school,tags,ring,met_where').order('id').range(from, from + 999)
    if (error) throw error
    out.push(...((data ?? []) as Known[]))
    if (!data || data.length < 1000) return out
  }
}

async function details(db: SupabaseClient, p: Known, people: Map<string, Known>, h: Handles): Promise<string> {
  const [ties, notes, todos] = await Promise.all([
    db.from('ties').select('a_id,b_id').or(`a_id.eq.${p.id},b_id.eq.${p.id}`),
    db.from('note_people').select('notes(kind,body,created_at)').eq('person_id', p.id).limit(60),
    db.from('todos').select('id,title,due_on').eq('person_id', p.id).is('done_at', null).order('due_on', { ascending: true, nullsFirst: false }).limit(20),
  ])
  const knows = (ties.data ?? []).map((t) => (t.a_id === p.id ? t.b_id : t.a_id)).map((id) => (id ? people.get(id) : null)).filter((x): x is Known => !!x)
  // deno-lint-ignore no-explicit-any
  const written = (notes.data ?? []).map((x: any) => x.notes).filter(Boolean).sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 6)
  return [
    line(p, h),
    p.school ? `School: ${p.school}` : '', p.met_where ? `Met: ${p.met_where}` : '', p.tags?.length ? `Interests: ${p.tags.join(', ')}` : '',
    `Knows: ${knows.length ? knows.slice(0, 20).map((k) => `${h.of(k.id)} ${k.name}`).join(', ') : 'nobody else on the map'}`,
    // deno-lint-ignore no-explicit-any
    written.length ? 'Notes, newest first:\n' + written.map((n: any) => `- ${String(n.created_at).slice(0, 10)} ${n.kind}: ${String(n.body).replace(/\s+/g, ' ').slice(0, 320)}`).join('\n') : 'No notes yet.',
    todos.data?.length ? 'Open to-dos:\n' + todos.data.map((t) => `${h.todo(t.id, t.title)} | ${t.title} | ${t.due_on || 'no date'}`).join('\n') : 'No open to-dos.',
  ].filter(Boolean).join('\n')
}

async function openTodos(db: SupabaseClient, people: Map<string, Known>, h: Handles): Promise<string> {
  const { data, error } = await db.from('todos').select('id,title,due_on,person_id').is('done_at', null).order('due_on', { ascending: true, nullsFirst: false }).limit(60)
  if (error) return 'Could not read the to-dos.'
  if (!data.length) return 'Nothing is open.'
  return data.map((t) => { const p = t.person_id ? people.get(t.person_id) : null; return [h.todo(t.id, t.title), t.title, t.due_on || 'no date', p ? `${h.of(p.id)} ${p.name}` : 'nobody'].join(' | ') }).join('\n')
}

/** What the model is told: the date, who was probably named, and what was said. */
function brief(ask: Ask, people: Known[], byId: Map<string, Known>, h: Handles): string {
  const said = ask.turns.filter((t) => t.who === 'you').map((t) => t.text).join(' ')
  const about = ask.about ? byId.get(ask.about) : null
  const near = heard(said, people).filter((p) => p !== about)
  return [
    `Today is ${ask.weekday}, ${ask.today}. There are ${people.length} people on the map.`,
    about ? `The page open on their phone when they spoke, the likeliest "he", "she" or "they":\n${line(about, h)}` : '',
    near.length ? `People whose names sound like something that was said (some will be coincidence):\n${near.map((p) => line(p, h)).join('\n')}` : 'Nobody on the map has a name that sounds like anything that was said.',
    ...ask.turns.map((t) => (t.who === 'you' ? `<said>\n${t.text}\n</said>` : `You asked them: ${t.text}`)),
  ].filter(Boolean).join('\n\n')
}

// After a fallback to another model, what the first model wrote before the switch cannot be sent back as it was.
function echo(content: Anthropic.Beta.BetaContentBlock[]): Anthropic.Beta.BetaContentBlockParam[] {
  const cut = content.map((b) => b.type as string).lastIndexOf('fallback')
  const kept = cut < 0 ? content : content.filter((b, i) => i >= cut || !['thinking', 'redacted_thinking', 'tool_use'].includes(b.type))
  return kept as Anthropic.Beta.BetaContentBlockParam[]
}

async function plan(client: Anthropic, db: SupabaseClient, ask: Ask): Promise<Plan> {
  const people = await everyone(db), byId = new Map(people.map((p) => [p.id, p])), h = new Handles()
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: brief(ask, people, byId, h) }]
  let spent = { in: 0, out: 0 }
  for (let call = 1; call <= MAX_CALLS; call++) {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      tools: TOOLS,
      messages,
      output_config: { effort: EFFORT, format: { type: 'json_schema', schema: PLAN_SCHEMA } },
      // If the model declines for a policy reason, the same request is tried once on Anthropic's recommended substitute.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
    spent = { in: spent.in + res.usage.input_tokens, out: spent.out + res.usage.output_tokens }
    if (res.stop_reason === 'refusal') return { say: 'I cannot help with that one.', ask: false, actions: [], show: [] }
    if (res.stop_reason === 'max_tokens') throw new Error('The answer was cut short.')
    const uses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
    if (res.stop_reason !== 'tool_use' || !uses.length) {
      const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('')
      console.log(`voice: ${call} call(s), ${spent.in} tokens in, ${spent.out} out, served by ${res.model}`)
      return checkPlan(JSON.parse(text), { person: h.person, todo: h.todoOf })
    }
    messages.push({ role: 'assistant', content: echo(res.content) })
    const results = await Promise.all(uses.map(async (use): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
      const input = (use.input ?? {}) as { query?: unknown; person?: unknown }
      let content: string, is_error = false
      try {
        if (use.name === 'find_people') { const hits = find(String(input.query ?? ''), people, 12); content = hits.length ? hits.map((p) => line(p, h)).join('\n') : 'Nobody on the map matches that.' }
        else if (use.name === 'person_details') { const id = h.person(String(input.person ?? '')), p = id ? byId.get(id) : null; if (p) content = await details(db, p, byId, h); else { content = 'No such handle. Use find_people first.'; is_error = true } }
        else if (use.name === 'open_todos') content = await openTodos(db, byId, h)
        else { content = 'There is no such tool.'; is_error = true }
      } catch (e) { console.error('voice: tool failed', use.name, e); content = 'That lookup failed.'; is_error = true }
      return { type: 'tool_result', tool_use_id: use.id, content, is_error }
    }))
    messages.push({ role: 'user', content: results })
  }
  throw new Error('Too many lookups for one utterance.')
}

/** What the app sent, checked: a few turns of plain text and a date. */
function read(body: unknown): Ask | null {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const turns = (Array.isArray(b.turns) ? b.turns : []).filter((t) => t && (t.who === 'you' || t.who === 'intesa') && typeof t.text === 'string' && t.text.trim()).map((t) => ({ who: t.who, text: String(t.text).trim().slice(0, 4000) })).slice(-12)
  if (!turns.length || turns[turns.length - 1].who !== 'you' || turns.reduce((n, t) => n + t.text.length, 0) > 8000) return null
  const today = typeof b.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10)
  const weekday = typeof b.weekday === 'string' && /^[A-Za-z]{3,12}$/.test(b.weekday) ? b.weekday : new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  return { turns, today, weekday, about: typeof b.about === 'string' && /^[0-9a-f-]{36}$/i.test(b.about) ? b.about : undefined }
}

async function handle(request: Request, ctx: SupabaseContext): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'method' })
  const user = ctx.userClaims?.id
  if (!user || !(USERS.includes('*') || USERS.includes(user))) return json(403, { error: 'not_allowed' })
  const key = Deno.env.get('ANTHROPIC_API_KEY')?.trim()
  if (!key) return json(503, { error: 'no_key' })
  const ask = read(await request.json().catch(() => null))
  if (!ask) return json(400, { error: 'bad_request' })
  try {
    return json(200, await plan(new Anthropic({ apiKey: key }), ctx.supabase, ask))
  } catch (e) {
    // The person sees one plain line; the detail stays in the function's log.
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('voice: the Anthropic key was refused', e.status); return json(503, { error: 'bad_key' }) }
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'busy' })
    if (e instanceof Anthropic.APIConnectionError) { console.error('voice: could not reach Anthropic', e.message); return json(502, { error: 'unreachable' }) }
    if (e instanceof Anthropic.APIError) { console.error('voice: Anthropic said', e.status, e.message); return json(e.status === 402 ? 503 : 502, { error: e.status === 402 ? 'no_credit' : e.status && e.status >= 500 ? 'unreachable' : 'failed' }) }
    console.error('voice: failed', e)
    return json(500, { error: 'failed' })
  }
}

Deno.serve(pipeline([withSupabase({ auth: 'user', cors: { headers: CORS_HEADERS } })], (request, ctx) => handle(request, ctx)))
