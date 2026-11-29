import 'jsr:@supabase/functions-js@2.108.2/edge-runtime.d.ts'

import { pipeline } from 'npm:@supabase/middleware@1'
import { withSupabase, type SupabaseContext } from 'npm:@supabase/server@1'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.108.2'

import { gather, type MailFound, type MailStatus, type Sent } from '../_shared/mail.ts'

// Intesa's connection to Gmail. It answers one question: who do you write to, and how lately?
//   status      Is a mailbox connected? If not, the address to send the person to so they can connect one.
//   (callback)  Google sends the person back here after they agree; the connection is saved and they are told to return.
//   read        Read the To, Cc and date of the last so-many sent messages and say who they were written to.
//   disconnect  Forget the mailbox and tell Google to cancel the permission.
// The permission asked for is gmail.metadata: headers only. Google will not hand this function the text of a message.
// Nothing about anyone is written to the map here; the app shows the list and adds whoever the person keeps.
// The token that keeps the connection lives in mail_accounts, which only the service role can read.

const env = (k: string, d = '') => Deno.env.get(k)?.trim() || d
const CLIENT_ID = env('GOOGLE_CLIENT_ID'), CLIENT_SECRET = env('GOOGLE_CLIENT_SECRET')
/** Where the app lives; the person is sent back here after connecting. */
const SITE = env('SITE_URL', 'https://krisg13.github.io/intesa/')
/** This function's own public address, which Google must be given exactly as the place to send people back to. */
const HERE = env('GMAIL_FUNCTION_URL', `${env('SUPABASE_URL')}/functions/v1/gmail`)
// Google's addresses. They can be pointed elsewhere for testing without a Google account.
const AUTH_URL = env('GOOGLE_AUTH_URL', 'https://accounts.google.com/o/oauth2/v2/auth')
const TOKEN_URL = env('GOOGLE_TOKEN_URL', 'https://oauth2.googleapis.com/token')
const REVOKE_URL = env('GOOGLE_REVOKE_URL', 'https://oauth2.googleapis.com/revoke')
const GMAIL = env('GMAIL_API_URL', 'https://gmail.googleapis.com/gmail/v1')
const SCOPE = 'https://www.googleapis.com/auth/gmail.metadata'
const MOST = 1000

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Apikey, X-Client-Info',
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } })

// ───────────────────────── the signed note that ties Google's answer to the person who asked ─────────────────────────
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
async function sign(text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('intesa-gmail-state:' + CLIENT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))))
}
/** A note naming the person, good for twenty minutes, that cannot be forged without the client secret. */
async function stateFor(user: string): Promise<string> {
  const body = b64(new TextEncoder().encode(JSON.stringify({ u: user, e: Date.now() + 20 * 60000 })))
  return `${body}.${await sign(body)}`
}
async function userFrom(state: string): Promise<string | null> {
  const [body, mark] = state.split('.')
  if (!body || !mark || mark !== (await sign(body))) return null
  try { const s = JSON.parse(new TextDecoder().decode(unb64(body))); return typeof s.u === 'string' && typeof s.e === 'number' && s.e > Date.now() ? s.u : null } catch { return null }
}

// ───────────────────────── Google ─────────────────────────
class GoogleError extends Error { constructor(public code: string, detail: string) { super(detail) } }
async function token(params: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; scope?: string }> {
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }) })
  const out = await res.json().catch(() => ({}))
  // invalid_grant: the permission was withdrawn, or (for an app Google still lists as "testing") it ran out after a week.
  if (!res.ok || !out.access_token) throw new GoogleError(out.error === 'invalid_grant' ? 'expired' : 'google', `token: ${res.status} ${out.error ?? ''} ${out.error_description ?? ''}`)
  return out
}
/** One call to Gmail, waiting and trying again when Google says it is being asked too fast. */
async function gmail(access: string, path: string): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${GMAIL}/users/me/${path}`, { headers: { Authorization: `Bearer ${access}` } })
    if (res.ok) return await res.json()
    const slow = res.status === 429 || res.status >= 500 || (res.status === 403 && /rate|quota/i.test(await res.clone().text()))
    if (!slow || attempt >= 4) throw new GoogleError(res.status === 401 ? 'expired' : 'google', `gmail ${path.split('?')[0]}: ${res.status} ${(await res.text()).slice(0, 200)}`)
    await new Promise((r) => setTimeout(r, 400 * 2 ** attempt + Math.random() * 300))
  }
}
/** Run `work` over every item, a few at a time. */
async function pooled<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length); let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i]) } }))
  return out
}

/** The last `count` sent messages, reduced to who they were to and when. */
async function sent(access: string, count: number): Promise<Sent[]> {
  const ids: string[] = []
  for (let page = ''; ids.length < count; ) {
    const r = await gmail(access, `messages?labelIds=SENT&maxResults=${Math.min(500, count - ids.length)}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`) as { messages?: { id: string }[]; nextPageToken?: string }
    ids.push(...(r.messages ?? []).map((m) => m.id))
    if (!r.nextPageToken || !r.messages?.length) break
    page = r.nextPageToken
  }
  return await pooled(ids.slice(0, count), 8, async (id): Promise<Sent> => {
    const m = await gmail(access, `messages/${id}?format=metadata&metadataHeaders=To&metadataHeaders=Cc`) as { internalDate?: string; payload?: { headers?: { name: string; value: string }[] } }
    const head = (name: string) => (m.payload?.headers ?? []).filter((h) => h.name.toLowerCase() === name).map((h) => h.value).join(', ')
    return { to: head('to'), cc: head('cc'), at: Number(m.internalDate) || 0 }
  })
}

// ───────────────────────── what the app asks for ─────────────────────────
type Account = { email: string; refresh_token: string; last_read_at: string | null }
const account = async (admin: SupabaseClient, user: string) => (await admin.from('mail_accounts').select('email,refresh_token,last_read_at').eq('owner_id', user).maybeSingle()).data as Account | null

async function status(admin: SupabaseClient, user: string): Promise<MailStatus> {
  const ready = !!(CLIENT_ID && CLIENT_SECRET), a = await account(admin, user)
  const url = ready && !a ? `${AUTH_URL}?${new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: HERE, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state: await stateFor(user) })}` : ''
  return { ready, connected: !!a, email: a?.email ?? '', lastRead: a?.last_read_at ?? null, url }
}

async function read(admin: SupabaseClient, user: string, count: number): Promise<MailFound> {
  const a = await account(admin, user)
  if (!a) throw new GoogleError('not_connected', 'no mailbox')
  let access: string
  try { access = (await token({ grant_type: 'refresh_token', refresh_token: a.refresh_token })).access_token }
  catch (e) { if (e instanceof GoogleError && e.code === 'expired') await admin.from('mail_accounts').delete().eq('owner_id', user); throw e }
  const found = gather(await sent(access, count), [a.email])
  await admin.from('mail_accounts').update({ last_read_at: new Date().toISOString() }).eq('owner_id', user)
  console.log(`gmail: read ${found.read} sent messages, ${found.people.length} people, ${found.pairs.length} pairs`)
  return { ...found, me: a.email }
}

async function disconnect(admin: SupabaseClient, user: string) {
  const a = await account(admin, user)
  if (a) { await fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: a.refresh_token }) }).catch(() => {}); await admin.from('mail_accounts').delete().eq('owner_id', user) }
}

// ───────────────────────── where Google sends the person back ─────────────────────────
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const page = (title: string, line: string) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Intesa</title>
<style>body{margin:0;font:1.2rem/1.5 "Iowan Old Style",Palatino,Georgia,serif;background:#fffff8;color:#111}@media(prefers-color-scheme:dark){body{background:#151515;color:#ddd}a{color:#ddd}}main{max-width:30rem;margin:18vh auto 0;padding:0 1.5rem}h1{font-weight:400;font-size:2.2rem;line-height:1.1;margin:0 0 1rem}p{margin:0 0 1.2rem}a{color:#111;font-variant:small-caps;letter-spacing:.08em}</style>
<main><h1>${esc(title)}</h1><p>${esc(line)}</p><p><a href="${esc(SITE)}">Back to Intesa</a></p></main></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })

async function callback(url: URL, admin: SupabaseClient): Promise<Response> {
  const sorry = (why: string) => page('Gmail was not connected', why)
  if (url.searchParams.get('error')) return sorry('You chose not to, or Google would not allow it. Nothing has changed. You can try again from Intesa.')
  const code = url.searchParams.get('code'), user = await userFrom(url.searchParams.get('state') ?? '')
  if (!code || !user) return sorry('That link has run out. Go back to Intesa and choose Gmail again.')
  try {
    const t = await token({ grant_type: 'authorization_code', code, redirect_uri: HERE })
    if (!t.refresh_token) return sorry('Google did not give lasting permission. Go back to Intesa and choose Gmail again.')
    if (t.scope && !t.scope.split(' ').includes(SCOPE)) return sorry('The box that lets Intesa see who you write to was left unticked. Go back to Intesa, choose Gmail again, and leave it ticked.')
    const me = await gmail(t.access_token, 'profile') as { emailAddress?: string }
    const { error } = await admin.from('mail_accounts').upsert({ owner_id: user, provider: 'google', email: (me.emailAddress ?? '').toLowerCase(), refresh_token: t.refresh_token, scope: t.scope ?? SCOPE, connected_at: new Date().toISOString(), last_read_at: null })
    if (error) throw error
    return page('Gmail is connected', `Intesa can now see who ${me.emailAddress ?? 'you'} writes to and when, and nothing of what is written. Go back to the app; it carries on from here.`)
  } catch (e) { console.error('gmail: callback failed', e instanceof Error ? e.message : e); return sorry('Something went wrong on the way back from Google. Go back to Intesa and try again.') }
}

async function handle(request: Request, ctx: SupabaseContext): Promise<Response> {
  const url = new URL(request.url)
  // Google's redirect arrives as a plain page load, with no session; the signed note in it says whose mailbox this is.
  if (request.method === 'GET') return CLIENT_ID && CLIENT_SECRET ? callback(url, ctx.supabaseAdmin) : page('Gmail is not set up', 'This copy of Intesa has not been given a Google client yet.')
  const user = ctx.userClaims?.id
  if (request.method !== 'POST' || !user) return json(401, { error: 'signed_out' })
  const body = (await request.json().catch(() => ({}))) as { action?: string; count?: number }
  try {
    if (body.action === 'status') return json(200, await status(ctx.supabaseAdmin, user))
    if (body.action === 'disconnect') { await disconnect(ctx.supabaseAdmin, user); return json(200, await status(ctx.supabaseAdmin, user)) }
    if (body.action === 'read') {
      if (!CLIENT_ID || !CLIENT_SECRET) return json(503, { error: 'not_ready' })
      return json(200, await read(ctx.supabaseAdmin, user, Math.max(10, Math.min(MOST, Math.round(Number(body.count) || 500)))))
    }
    return json(400, { error: 'bad_request' })
  } catch (e) {
    if (e instanceof GoogleError) { console.error('gmail:', e.code, e.message); return json(e.code === 'google' ? 502 : 409, { error: e.code }) }
    console.error('gmail: failed', e)
    return json(500, { error: 'failed' })
  }
}

Deno.serve(pipeline([withSupabase({ auth: ['user', 'none'], cors: { headers: CORS_HEADERS } })], (request, ctx) => handle(request, ctx)))
