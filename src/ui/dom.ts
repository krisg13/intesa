// The fixed pieces of the page that more than one module touches, and the small helpers they share.
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** A named control inside a form. */
export const field = (f: HTMLFormElement, name: string) => f.elements.namedItem(name) as HTMLInputElement;

export const isPhone = () => matchMedia('(max-width:900px)').matches;
export const page=el('page'), emptyEl=el('empty');
export const q=el<HTMLInputElement>('q'), results=el('results'), panel=el('panel'), panelBody=el('panelBody'), listPanel=el('listPanel'), listBody=el('listBody'), notesPanel=el('notesPanel'), notesBody=el('notesBody'), hint=el('hint'), scrimR=el('scrimR');
const importNote=el('importNote');

/** On a phone a person opens as a sheet: peeking at half height, or filling the screen. */
export function sheet(st: 'peek' | 'full' | null){ if (st) document.body.dataset.sheet=st; else delete document.body.dataset.sheet; }
/** True while a person's page, the People list or Notes is showing. */
export const anyPanelOpen = () => !(panel.hidden && listPanel.hidden && notesPanel.hidden);
export function syncEmpty(){ const none = !anyPanelOpen(); emptyEl.hidden = !none; if (none) sheet(null); }
const ESC: Record<string, string> = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'};
export function esc(s: unknown){ return String(s).replace(/[&<>"]/g,c=>ESC[c]); }
/** One line of plain feedback under the actions; empty clears it. */
export function say(msg: string){ importNote.hidden=!msg; importNote.textContent=msg||''; }
