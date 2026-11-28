// Bringing people in from the phone's contacts. The app only ever sees the people you pick.
import { tidyCity } from '@/data/places';
import { saveStore } from '@/data/store';
import { nodes } from '@/model';
import { ContactPicker, browserContacts, canPickContacts, type PickedContact } from '@/native';
import type { Person } from '@/types';
import { el, say } from '@/ui/dom';
import { createPerson, graphChanged } from '@/ui/edit';
import { select } from '@/ui/select';

export async function importContacts(){
  if (!canPickContacts){ say('This browser can’t read your contacts. The Intesa app on your phone asks whenever you add one; here, add people by name.'); return; }
  try{
    if (ContactPicker){ const r=await ContactPicker.pick(); addContacts(Array.isArray(r.items)?r.items:[]); return; }
    const picked=await browserContacts!.select(['name','email','tel'],{multiple:true});
    addContacts(picked.map(c=>({ name:((c.name&&c.name[0])||'').trim(), email:(c.email&&c.email[0])||'', phone:(c.tel&&c.tel[0])||'' })));
  }catch(e){ say('Could not read your contacts.'); }
}
/** Add the picked people who are not already on the map, and open the last one. */
export function addContacts(items: PickedContact[]){
  let last: Person | null=null, added=0;
  for (const c of items){ const name=(c.name||'').trim(); if (!name) continue;
    const existing=nodes.find(p=>p.name.toLowerCase()===name.toLowerCase()); if (existing){ last=existing; continue; }
    last=createPerson({ name, email:c.email||'', phone:c.phone||'', company:c.company||'', title:c.title||'', city:tidyCity([c.city,c.state].filter(Boolean).join(', ')), sources:['Phone contacts'] }); added++; }
  if (added){ saveStore(); graphChanged(); }
  if (last) select(last);
  say(items.length ? (added ? `${added} added from your contacts.` : 'Everyone you picked is already on the map.') : '');
}
export function initContacts(){
  el('importBtn').addEventListener('click',importContacts);
}
