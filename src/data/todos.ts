// To-dos: what you mean to do, usually about someone. Add one, mark it done. Done, it leaves the list.
// Signed out, they are kept in this browser with the other edits; signed in, each change is also written to the database.
import { cloud } from '@/data/cloud';
import { saveStore, store } from '@/data/store';
import { uuid } from '@/lib/id';
import { byDue } from '@/lib/todos';
import type { Todo } from '@/types';

/** Everything still to do, soonest due first. */
export const openTodos = (): Todo[] => byDue(store.todos);
export const todosFor = (personId: string): Todo[] => byDue(store.todos.filter(t=>t.person===personId));

export function addTodo(init: { title: string; due?: string; person?: string }): Todo {
  const todo: Todo={ id:uuid(), title:init.title.trim(), due:init.due||'', person:init.person&&init.person!=='you'?init.person:'', at:new Date().toISOString() };
  store.todos.push(todo); cloud.addTodo(todo); saveStore(); return todo;
}
export function doneTodo(id: string){
  const i=store.todos.findIndex(t=>t.id===id); if (i<0) return;
  store.todos.splice(i,1); cloud.doneTodo(id); saveStore();
}
/** Someone left the map: what you meant to do about them stays, without their name. The database does the same on its side. */
export function unlinkTodos(personId: string){ for (const t of store.todos) if (t.person===personId) t.person=''; }
