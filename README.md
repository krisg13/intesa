Intesa

A map of the people you know, and how you are connected. Phone-first; sample data until you sign in.

One web app, built once and shipped three ways: the website (GitHub Pages), the iPhone app (Capacitor), and later Android.
Supabase holds the data; agents such as Claude and Grok read and write it through an MCP server.

Layout
- `index.html`, `src/` — the app. TypeScript, no UI framework; the map is drawn on a canvas with d3-force.
  - `src/model.ts` — people, ties and everything worked out from them. No DOM; fully unit-tested.
  - `src/data/` — the sample map, edits kept in the browser, and sync with Supabase (`cloud.ts`, `rows.ts`).
  - `src/graph/` — layout, drawing, pointer input, the Geography projection.
  - `src/ui/` — the person page, edit form, search, views, account sheet.
  - `src/voice/` — speech to sentence to fields. `parse.ts` is the rule parser.
  - `src/native.ts` — the two things the page asks of a phone: `Speech` and `ContactPicker`.
  - `src/state.ts` — what is on screen right now, shared by drawing and panels.
- `public/` — files served as they are: fonts, icons, manifest, service worker, `config.js`, the OAuth consent page.
- `native/` — the Capacitor plugin that implements `Speech` and `ContactPicker` on iOS (Swift). Android goes beside it.
- `ios/` — the Xcode project Capacitor generates and syncs.
- `supabase/` — schema (`migrations/`), the MCP server (`functions/mcp/`), generated types (`functions/_shared/`), sign-in mail.
- `tests/` — unit tests for the model, the parser, vCards and row mapping.

Commands
    npm install
    npm run dev          # the app at http://localhost:5173, sample data
    npm run check        # type-check and unit tests
    npm run build        # dist/, used by the website and the phone apps
    npm run ios          # build, then copy into the iOS project; open ios/App/App.xcodeproj and Run
    npm run types        # regenerate database types from the local Supabase stack

iPhone app
Needs Xcode. `npm run ios`, open `ios/App/App.xcodeproj`, pick your team under Signing, choose your phone, Run.
Listening uses Apple's on-device SpeechAnalyzer on iOS 26 and later, with the names on your map as hints, and the older
recogniser before that. The Simulator has no speech model, so Speak can only be judged on a real phone.
If an older Intesa build is on the device or simulator, delete it first: iOS keeps the old window setup otherwise.

Backend
Supabase: Postgres with Row Level Security, so each person sees only their own map; sign-in by emailed code; an Edge Function
that serves the Model Context Protocol. Every row records who wrote it: `you`, or an agent's client id, shown by name in the app.

Tables: `profiles`, `people`, `ties` (a_id null = you), `notes`, `lists`, `todos`, `activity`.
MCP tools: whoami, search_people, get_person, create_person, update_person, delete_person, connect_people, disconnect_people,
add_note, update_note, list_notes, delete_note, list_todos, add_todo, update_todo, complete_todo, delete_todo, list_lists, create_list,
who_is_overdue, recent_activity.

Run the backend locally (Docker running; ports are in the 544xx range so they do not collide with another project):
    brew install supabase/tap/supabase
    echo '[]' > supabase/signing_keys.json && supabase gen signing-key --algorithm ES256 --append   # once, never committed
    export INTESA_SITE_URL=http://localhost:5173
    supabase start
    cp supabase/functions/mcp/.env.example supabase/functions/.env
    supabase functions serve mcp --env-file supabase/functions/.env
Point the page at it from the browser console, then reload:
    localStorage.setItem('intesa.supabase', JSON.stringify({ url: 'http://127.0.0.1:54421', anonKey: '<publishable key from supabase status>' }))
Sign-in codes arrive in the local mail catcher at http://127.0.0.1:54424.

Deploy the backend
    supabase link --project-ref <ref>
    INTESA_SITE_URL=https://krisg13.github.io/intesa supabase config push
    supabase db push
    supabase functions deploy mcp
Then put the project URL and publishable key in `public/config.js`.
The live project is `sssbxtjqvollmknofuhu`. The command line may be signed in to a different Supabase account; give these
commands that project's access token in `SUPABASE_ACCESS_TOKEN` rather than running `supabase login`, which replaces the stored one.
`db push` and `functions deploy` need `--remote`/a link and `--yes` when not run by hand.
Sign-in mail: until a mail service is connected (`[auth.email.smtp]`), a free project sends Supabase's own mail, which carries a
link and no code, goes only to the project's own members, and cannot be restyled, so `config push` fails on the two template
sections (comment them out for the push). The page signs in from that link as well as from a code.
With no mail at all, the project's owner can make a code: `npm run code -- you@example.com`, then "I have a code" on the sign-in sheet. Agents connect to `<project url>/functions/v1/mcp`;
the consent page is served at `<site url>/oauth/consent/`.

Places and schools
`public/data/cities.tsv` (37,000 places: every US place of 1,000 people or more, 15,000 or more elsewhere) and
`public/data/schools.tsv` (2,300 US colleges) feed Geography and the City and School suggestions. They are generated by
`scripts/build-data.mjs` from `all-the-cities` (MIT; GeoNames data, CC BY 4.0) and `us-colleges` (ISC), which are not
dependencies of the project. Colleges outside the US are not listed yet.

Bringing people in
"Bring people in" (`src/ui/contacts.ts`) takes people from the phone's picker, from every contact on the phone (the native
`ContactPicker.all`, which asks for the Contacts permission), or from a file: LinkedIn's Connections export (.zip or .csv),
contact cards (.vcf) or a Google or Outlook contacts spreadsheet (`src/lib/importers.ts`, `src/lib/unzip.ts`). The list is
shown first; a name already on the map is never added twice, only its blanks are filled. Saving goes in batches of 200
(`cloud.savePeople`), and the map is read back a page of 1,000 rows at a time, the most the API returns per request.

Gmail
"Bring people in", then Gmail (`src/ui/mail.ts`), puts the people you write to on the map, with how often and how lately.
The `gmail` Edge Function (`supabase/functions/gmail`) asks Google for one permission, gmail.metadata, which gives the To,
Cc and date of a message and never its text. It reads the last 100, 500 or 1,000 messages you sent, leaves out your own
addresses and anything that is not a person (`_shared/mail.ts`), and answers with who you wrote to; the app shows the list
and adds whoever you keep. Two people on the same small message more than once are tied together. Connecting happens on
Google's own page in the browser; Google sends the person back to the function, which keeps the connection in
`mail_accounts`, a table only the service role can read. The function needs the secrets `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`: an OAuth client of type "Web application" whose redirect URI is the function's own address,
`https://<project>.supabase.co/functions/v1/gmail`. While Google lists the app as "testing", its permission lapses after a
week and the app asks to connect again.

Speaking to Intesa
Signed in, "Speak" sends what you said to the `voice` Edge Function (`supabase/functions/voice`), which asks Claude who and
what you meant. It looks people up on your map as it needs to, names matched by sound (`_shared/match.ts`), and answers with a
plan: people to add or update, a note, to-dos, connections, or one question back, or the answer to a question of yours
(`_shared/voice.ts`, shared with the app). The function changes nothing. The app lists the plan in plain lines
(`src/voice/ask.ts`) and makes the changes when you accept them (`src/voice/apply.ts`), through the same code as a change made
by hand. To-dos made this way show on the person's page and above the notes (`src/data/todos.ts`).
The function needs two secrets: `ANTHROPIC_API_KEY`, and `VOICE_USERS`, the user ids allowed to spend it (`*` for anyone
signed in; unset, nobody). Deploy with `supabase functions deploy voice --use-api`. Signed out, or when the function cannot be
used, Speak falls back to the add form filled in by rules (`src/voice/parse.ts`).

Publishing the website
Pushing to `main` runs `.github/workflows/pages.yml`: check, build, publish `dist/` to GitHub Pages. The repository's Pages
source must be set to "GitHub Actions". Bump `VERSION` in `public/sw.js` when the files the service worker keeps change.
