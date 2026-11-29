// To-dos as they appear on a person's page and at the top of Notes: one line each, with the date it is due.
import { doneTodo } from '@/data/todos';
import { dueLabel } from '@/lib/todos';
import { byId } from '@/model';
import type { Todo } from '@/types';
import { esc } from '@/ui/dom';

/** The lines. `withWho` adds the person each is about, for a list that is not already on their page. */
export function todoRows(list: Todo[], withWho=false): string {
  return list.map(t=>{ const due=dueLabel(t.due), who=withWho&&t.person?byId.get(t.person):null;
    return `<div class="tn td"><span class="k${/late|yesterday/.test(due)?' late':''}">${esc(due||'To do')}</span><p>${esc(t.title)}${who?` <i>${esc(who.name)}</i>`:''}</p><span class="tick"><button type="button" data-done="${esc(t.id)}">Done</button></span></div>`; }).join('');
}
/** Make the Done buttons work; `after` redraws whatever is showing them. */
export function wireTodos(root: HTMLElement, after: () => void){
  root.querySelectorAll<HTMLElement>('[data-done]').forEach(b=>b.addEventListener('click',()=>{ doneTodo(b.dataset.done!); after(); }));
}
