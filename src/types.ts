import type { SimulationNodeDatum } from 'd3-force';
import type { ZoomTransform } from 'd3-zoom';

/** The text fields of a person that the edit form reads and writes. */
export type Field = 'name' | 'title' | 'company' | 'city' | 'school' | 'workEmail' | 'personalEmail' | 'phone' | 'linkedin' | 'facebook' | 'instagram' | 'xhandle' | 'where' | 'when';

/** How someone who is not a direct contact came to be on the map. */
export interface Via { id: string; how: 'cc' | 'invite' | 'group' | 'note' | 'intro' | 'said'; n?: number; last?: string; q?: string }
export interface Thread { ch: string; subject: string; date: string; snippet: string }

/**
 * A person on the map. `degree` is the ring they are drawn in (0 is you); `ring` is the ring they were given,
 * by you or by the data. The layout fields at the end are filled in when the map is built, before anything draws.
 */
export interface Person extends SimulationNodeDatum, Partial<Record<Field, string>> {
  id: string; name: string; title: string; company: string; school: string; city: string;
  tags: string[]; degree: number; ring?: number; sources: string[]; anchors?: string[];
  via?: Via; threads?: Thread[];
  /** How many times you have written to them, and when last: as it reads ("Nov 20"), and as a day (2026-11-20) when it came from your mail. */
  emailCount?: number; lastContact?: string; lastOn?: string;
  /** Who added them: "you", or an agent's client id. */
  by?: string;
  /** True while they exist only in the add form. */
  isNew?: boolean;
  x: number; y: number; deg: number; born: number; life: number; hs: number; gx: number; gy: number;
}
type Layout = 'x' | 'y' | 'deg' | 'born' | 'life' | 'hs' | 'gx' | 'gy';
/** A person as data, before the map has placed them. */
export type PersonData = Omit<Person, Layout> & Partial<Pick<Person, Layout>>;

/**
 * A tie between two people. It is created holding two ids; d3 replaces them with the people themselves when the
 * simulation takes the list. Code that may run before that reads the ends through `sid`.
 */
export interface Link { source: Person; target: Person; reason: string; w: number }

export interface Shared { k: 'company' | 'school' | 'city' | 'tag'; v: string; w: number }
export interface Pair { a: Person; b: Person }
export interface Hop { a: Person; b: Person; l: Link | undefined }

/** A note: free text, when it was written, and the people it is about. The first line reads as its title. */
export interface NoteDoc { id: string; body: string; kind: string; at: string; people: string[]; by?: string }
/** Something you mean to do, usually about someone. `due` is a day (YYYY-MM-DD) or empty; `person` an id or empty. Done, it is gone. */
export interface Todo { id: string; title: string; due: string; person: string; at: string }
export type PersonRecord = Record<Field, string> & { tags: string[]; ring: number };
/** Edits made to the sample map, kept in this browser. Unused once signed in. */
export interface Store {
  people: Record<string, PersonRecord>; added: { id: string; name: string }[]; removed: string[];
  linksAdded: [string, string][]; linksRemoved: [string, string][];
  /** Every note, newest first. Signed in, this mirrors the database. */
  notebook: NoteDoc[];
  /** What is still to do. Signed in, this mirrors the database. */
  todos: Todo[];
}

/** The edit form's working copy. */
export type Draft = Record<Field, string> & { tags: string[]; ring: number; links: Set<string>; note?: { k: string; t: string } | null };
export interface Dictate { text: string; listening: boolean; status: string }
/** What a spoken sentence was understood to say. */
export interface Parsed { name: string; where: string; when: string; through: string; company: string; title: string; reason: string }

export interface Tokens { bg: string; fg: string; muted: string; accent: string; deg2: string; deg3: string; path: string; warm: string; you: string; geo: string; light: boolean }

export interface View {
  W: number; H: number; DPR: number; transform: ZoomTransform; mode: 'web' | 'map';
  hover: Person | null; selected: Person | null;
  pathNodes: Set<Person>; pathLinks: Set<Link | undefined>; pathIdx: Map<Person, number>; pathSeq: Hop[]; pathT0: number;
  matchSet: Set<string> | null; sugActive: Pair | null; tokens: Tokens;
  editing: Person | null; draft: Draft | null; dictate: Dictate | null;
  /** True while a note is open for writing. */
  writing: boolean;
}
