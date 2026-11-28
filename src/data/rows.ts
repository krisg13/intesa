// How a person on the map and a row in the database correspond. The database types are generated from the schema
// (npm run types) and shared with the MCP server, so a column renamed there fails to compile here.
import type { Database } from '../../supabase/functions/_shared/database.types';
import type { Field, Person } from '@/types';

export type { Database };
export type PersonRow = Database['public']['Tables']['people']['Row'];
export type PersonInsert = Database['public']['Tables']['people']['Insert'];

type TextColumn = 'title' | 'company' | 'school' | 'city' | 'work_email' | 'personal_email' | 'phone' | 'linkedin' | 'facebook' | 'instagram' | 'x_handle' | 'met_where' | 'met_when';
const P2R: Record<Exclude<Field, 'name'>, TextColumn> = { title:'title',company:'company',school:'school',city:'city',workEmail:'work_email',personalEmail:'personal_email',phone:'phone',linkedin:'linkedin',facebook:'facebook',instagram:'instagram',xhandle:'x_handle',where:'met_where',when:'met_when' };
const FIELDS = Object.keys(P2R) as Exclude<Field, 'name'>[];

export function toRow(n: Person): PersonInsert {
  const r: PersonInsert={ id:n.id, name:n.name||'Someone', tags:n.tags||[], ring:n.ring||1, sources:n.sources||[] };
  for (const k of FIELDS) r[P2R[k]]=n[k]||''; return r;
}
/** A person as the map holds them. Where they sit is decided afterwards. */
export function toNode(r: PersonRow): Person {
  const n={ id:r.id, name:r.name, tags:r.tags||[], ring:r.ring||1, degree:r.ring||1, sources:r.sources||[], anchors:[], by:r.created_by } as unknown as Person;
  for (const k of FIELDS) n[k]=r[P2R[k]]||''; return n;
}
