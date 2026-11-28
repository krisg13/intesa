-- A note can be about several people, or nobody in particular.
-- Until now a note pointed at one person; the link moves into its own table and existing notes keep theirs.

create table public.note_people (
  note_id uuid not null references public.notes(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (note_id, person_id)
);
create index note_people_person_idx on public.note_people (person_id);
create index note_people_owner_idx on public.note_people (owner_id);
alter table public.note_people enable row level security;
-- You may only link your own note to your own person.
create policy "own note links" on public.note_people for all
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid())
    and exists (select 1 from public.people p where p.id = person_id and p.owner_id = auth.uid())
  );

insert into public.note_people (note_id, person_id, owner_id)
  select id, person_id, owner_id from public.notes where person_id is not null;

-- people_touch read notes.person_id; rebuild it on the links.
drop view public.people_touch;
alter table public.notes drop column person_id;

create view public.people_touch with (security_invoker = true) as
select p.id, p.owner_id, p.name, p.ring,
  greatest(p.updated_at,
    coalesce((select max(n.created_at) from public.notes n join public.note_people np on np.note_id = n.id where np.person_id = p.id), p.created_at),
    coalesce((select max(t.updated_at) from public.todos t where t.person_id = p.id), p.created_at)) as last_touch,
  (select count(*) from public.todos t where t.person_id = p.id and t.done_at is null) as open_todos
from public.people p;

alter publication supabase_realtime add table public.note_people;
