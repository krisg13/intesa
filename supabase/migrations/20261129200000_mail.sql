-- Mail. People gain how often and how lately you have written to them, and a table holds the connection to a mailbox.

alter table public.people
  add column email_count int not null default 0,
  add column last_contact date;

-- One mailbox per person, kept for the gmail function alone. Row security is on and there is no policy, so the app
-- can never read the token; the function reaches the table with the service role and tells the app only what it
-- needs to show: which address is connected, and when it was last read.
create table public.mail_accounts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null default 'google',
  email text not null default '',
  refresh_token text not null,
  scope text not null default '',
  connected_at timestamptz not null default now(),
  last_read_at timestamptz
);
alter table public.mail_accounts enable row level security;
revoke all on public.mail_accounts from anon, authenticated;
