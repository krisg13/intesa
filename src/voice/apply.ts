// Making the changes a plan proposes, once the person has accepted them. Each goes through the same code as a change
// made by hand, so the map, this browser's copy and the database stay in step.
import type { Action, FieldName, FieldValue } from '../../supabase/functions/_shared/voice';
import { addNote } from '@/data/notes';
import { saveStore } from '@/data/store';
import { addTodo, doneTodo } from '@/data/todos';
import { byId, rebuildIndex } from '@/model';
import type { Field, Person } from '@/types';
import { amend, connect, createPerson, graphChanged } from '@/ui/edit';

const COLUMN: Record<FieldName, Field> = { title:'title', company:'company', city:'city', school:'school', phone:'phone', work_email:'workEmail', personal_email:'personalEmail', linkedin:'linkedin', met_where:'where', met_when:'when' };
const fields = (set: FieldValue[]) => { const out: Partial<Record<Field, string>>={}; for (const s of set) out[COLUMN[s.field]]=s.value; return out; };

/**
 * Carry out the accepted changes, new people first so that everything else can refer to them.
 * Returns the people the changes touched, in the order they came up.
 */
export function applyPlan(actions: Action[]): Person[] {
  const made=new Map<string, Person>(), touched: Person[]=[];
  const touch=(p: Person | undefined | null)=>{ if (p && !touched.includes(p)) touched.push(p); return p; };
  for (const a of actions) if (a.do==='add_person'){
    const f=fields(a.set);
    made.set(a.ref, touch(createPerson({ name:a.name, title:f.title, company:f.company, city:f.city||'', school:f.school, phone:f.phone, email:f.personalEmail, workEmail:f.workEmail, linkedin:f.linkedin, where:f.where, when:f.when, tags:a.tags, ring:a.mentioned_only?3:1, sources:['Added by voice'] }))!);
  }
  rebuildIndex();
  const who=(ref: string)=>made.get(ref) || byId.get(ref) || null;
  for (const a of actions){
    if (a.do==='add_person'){ const p=made.get(a.ref)!; for (const k of a.knows){ const o=who(k); if (o) connect(p.id,o.id); } }
    else if (a.do==='update_person'){ const p=touch(who(a.person)); if (p) amend(p, fields(a.set), a.add_tags); }
    else if (a.do==='connect'){ const x=touch(who(a.a)), y=touch(who(a.b)); if (x&&y) connect(x.id,y.id); }
  }
  saveStore(); graphChanged();
  // Notes and to-dos last: by now everyone they are about is on the map and on the way to the database.
  for (const a of actions){
    if (a.do==='add_note'){ const people=a.people.map(who).filter((p): p is Person=>!!p); people.forEach(touch); addNote({ body:a.body, kind:a.kind, people:people.map(p=>p.id) }); }
    else if (a.do==='add_todo'){ const p=a.person?touch(who(a.person)):null; addTodo({ title:a.title, due:a.due_on, person:p?p.id:'' }); }
    else if (a.do==='done_todo') doneTodo(a.todo);
  }
  return touched;
}
