// Print a one-time sign-in code for an email, without sending any mail.
// For the owner of the Supabase project while no mail service is connected:  npm run code -- you@example.com
// Needs the project's access token: SUPABASE_ACCESS_TOKEN, or the macOS keychain item "intesa-supabase".
// Against the local stack instead: INTESA_API=http://127.0.0.1:54421 INTESA_SECRET=<secret key> npm run code -- you@example.com
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const fail = msg => { console.error(msg); process.exit(1); };
let email = (process.argv[2] || '').trim();
if (!email) { const rl = createInterface({ input: process.stdin, output: process.stdout }); email = (await rl.question('Email to sign in as: ')).trim(); rl.close(); }
if (!/^\S+@\S+\.\S+$/.test(email)) fail('That does not look like an email address.');

let api = process.env.INTESA_API, secret = process.env.INTESA_SECRET;
if (!api || !secret) {
  const url = (readFileSync(new URL('../public/config.js', import.meta.url), 'utf8').match(/url:\s*'(https:\/\/([a-z0-9]+)\.supabase\.co)'/) || []);
  if (!url[1]) fail('public/config.js names no Supabase project.');
  let token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) try { token = execFileSync('security', ['find-generic-password', '-s', 'intesa-supabase', '-a', 'intesa', '-w'], { encoding: 'utf8' }).trim(); } catch { fail('No access token: set SUPABASE_ACCESS_TOKEN or save one in the keychain as "intesa-supabase".'); }
  const res = await fetch(`https://api.supabase.com/v1/projects/${url[2]}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) fail(`Could not read the project's keys (${res.status}). Is the access token for the right Supabase account?`);
  const keys = await res.json();
  secret = (keys.find(k => k.type === 'secret') || keys.find(k => k.name === 'service_role') || {}).api_key;
  if (!secret) fail('The project has no secret key.');
  api = url[1];
}
const headers = { apikey: secret, 'Content-Type': 'application/json' };
if (!secret.startsWith('sb_')) headers.Authorization = `Bearer ${secret}`;
const res = await fetch(`${api}/auth/v1/admin/generate_link`, { method: 'POST', headers, body: JSON.stringify({ type: 'magiclink', email }) });
const out = await res.json().catch(() => ({}));
if (!res.ok || !out.email_otp) fail(`Could not make a code (${res.status}): ${out.msg || out.message || out.error_description || 'no reason given'}`);
console.log(`\n  Sign-in code for ${email}:  ${out.email_otp}\n\n  In Intesa: Sign in, type this email, choose "I have a code", and enter it. Good for one hour, once.\n`);
