// Notes: write one, change it, link people to it, delete it. One list serves the Notes page and every person's page.
// Signed out, notes are kept in this browser with the other edits; signed in, each change is also written to the database.
import { cloud } from '@/data/cloud';
import { saveStore, store } from '@/data/store';
import { uuid } from '@/lib/id';
import type { NoteDoc } from '@/types';
import { updateStats } from '@/ui/edit';

export const allNotes = (): NoteDoc[] => store.notebook;
export const noteById = (id: string): NoteDoc | null => store.notebook.find(n=>n.id===id) || null;
/** Every note linked to one person, newest first. */
export const notesFor = (personId: string): NoteDoc[] => store.notebook.filter(n=>n.people.includes(personId));

export function addNote(init: { body: string; kind?: string; people?: string[] }): NoteDoc {
  const note: NoteDoc={ id:uuid(), body:init.body.trim(), kind:init.kind||'Conversation', at:new Date().toISOString(), people:[...new Set(init.people||[])].filter(p=>p!=='you') };
  store.notebook.unshift(note); cloud.addNote(note); saveStore(); updateStats(); return note;
}
export function updateNote(id: string, patch: { body?: string; kind?: string; people?: string[] }){
  const note=noteById(id); if (!note) return;
  if (patch.body!==undefined) note.body=patch.body.trim();
  if (patch.kind!==undefined) note.kind=patch.kind;
  let relink=false;
  if (patch.people){ const next=[...new Set(patch.people)].filter(p=>p!=='you'); relink = next.length!==note.people.length || next.some(p=>!note.people.includes(p)); note.people=next; }
  cloud.updateNote(note,relink); saveStore();
}
export function removeNote(id: string){
  const i=store.notebook.findIndex(n=>n.id===id); if (i<0) return;
  store.notebook.splice(i,1); cloud.deleteNote(id); saveStore(); updateStats();
}
/** Someone left the map: their name comes off every note, and the notes stay. The database does the same on its side. */
export function unlinkPerson(personId: string){ for (const n of store.notebook) if (n.people.includes(personId)) n.people=n.people.filter(p=>p!==personId); }
